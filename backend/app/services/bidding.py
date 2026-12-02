from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RFQ, Supplier, Bid, ActivityLog
from app.schemas import BidCreate


def get_latest_bids(db: Session, rfq_id: int):
    statement = (
        select(Bid)
        .where(Bid.rfq_id == rfq_id)
        .order_by(Bid.id.desc())
    )

    latest = {}

    for bid in db.scalars(statement).all():
        if bid.supplier_id not in latest:
            latest[bid.supplier_id] = bid

    return latest


def calculate_ranks(latest_bids):
    ordered = sorted(
        latest_bids.values(),
        key=lambda bid: (bid.total_price, bid.id),
    )

    return {
        bid.supplier_id: rank
        for rank, bid in enumerate(ordered, start=1)
    }

def apply_extension(
    db: Session,
    rfq: RFQ,
    bid: Bid,
    now: datetime,
    old_ranks: dict,
    new_ranks: dict,
):
    if not rfq.british_auction_enabled:
        return

    window_start = rfq.current_close_at - timedelta(
        minutes=rfq.trigger_window_minutes
    )

    if now < window_start:
        return

    old_leader = next(
        (
            supplier_id
            for supplier_id, rank in old_ranks.items()
            if rank == 1
        ),
        None,
    )

    new_leader = next(
        (
            supplier_id
            for supplier_id, rank in new_ranks.items()
            if rank == 1
        ),
        None,
    )

    any_rank_changed = any(
        new_ranks[supplier_id] != rank
        for supplier_id, rank in old_ranks.items()
    )

    l1_changed = (
        old_leader is not None
        and old_leader != new_leader
    )

    trigger_matches = {
        "bid_received": True,
        "any_rank_change": any_rank_changed,
        "l1_change": l1_changed,
    }

    if not trigger_matches[rfq.extension_trigger]:
        return

    previous_close = rfq.current_close_at

    new_close = min(
        previous_close + timedelta(
            minutes=rfq.extension_minutes
        ),
        rfq.forced_close_at,
    )

    if new_close <= previous_close:
        return

    rfq.current_close_at = new_close

    db.add(
        ActivityLog(
            rfq_id=rfq.id,
            bid_id=bid.id,
            event_type="auction_extended",
            reason=(
                f"Trigger {rfq.extension_trigger} matched "
                f"within the last "
                f"{rfq.trigger_window_minutes} minutes"
            ),
            previous_close_at=previous_close,
            new_close_at=new_close,
            created_at=now,
        )
    )

def submit_bid(
    db: Session,
    rfq_id: int,
    payload: BidCreate,
):
    statement = (
        select(RFQ)
        .where(RFQ.id == rfq_id)
        .with_for_update()
    )

    rfq = db.scalar(statement)

    if rfq is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    now = datetime.now(timezone.utc)

    if now < rfq.start_at:
        raise HTTPException(
            status_code=409,
            detail="Auction has not started",
        )

    if now >= rfq.current_close_at:
        raise HTTPException(
            status_code=409,
            detail="Auction has closed",
        )

    supplier = db.get(Supplier, payload.supplier_id)

    if supplier is None:
        raise HTTPException(
            status_code=404,
            detail="Supplier not found",
        )

    if payload.valid_until < now.date():
        raise HTTPException(
            status_code=422,
            detail="Quote validity must not be in the past",
        )

    latest = get_latest_bids(db, rfq_id)
    old_ranks = calculate_ranks(latest)

    total = (
        payload.freight_charges
        + payload.origin_charges
        + payload.destination_charges
    )

    previous_bid = latest.get(payload.supplier_id)

    if previous_bid and total >= previous_bid.total_price:
        raise HTTPException(
            status_code=422,
            detail="New quote must be lower than your previous quote",
        )

    bid = Bid(
        rfq_id=rfq_id,
        **payload.model_dump(),
        submitted_at=now,
    )

    db.add(bid)
    db.flush()

    latest[bid.supplier_id] = bid
    new_ranks = calculate_ranks(latest)

    db.add(
        ActivityLog(
            rfq_id=rfq_id,
            bid_id=bid.id,
            event_type="bid_submitted",
            reason=f"Supplier {bid.supplier_id} submitted a quote",
            created_at=now,
        )
    )

    apply_extension(
        db=db,
        rfq=rfq,
        bid=bid,
        now=now,
        old_ranks=old_ranks,
        new_ranks=new_ranks,
    )

    db.commit()
    db.refresh(bid)

    return bid