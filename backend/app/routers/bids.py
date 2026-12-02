from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RFQ, Bid, Supplier, ActivityLog
from app.schemas import (
    BidCreate,
    BidResponse,
    RankedBidResponse,
    ActivityLogResponse,
)
from app.services.bidding import (
    submit_bid,
    get_latest_bids,
    calculate_ranks,
)


router = APIRouter(
    prefix="/api/rfqs",
    tags=["Bids"],
)


@router.post(
    "/{rfq_id}/bids",
    response_model=BidResponse,
    status_code=201,
)
def create_bid(
    rfq_id: int,
    payload: BidCreate,
    db: Session = Depends(get_db),
):
    return submit_bid(
        db=db,
        rfq_id=rfq_id,
        payload=payload,
    )

@router.get(
    "/{rfq_id}/rankings",
    response_model=list[RankedBidResponse],
)
def get_rankings(
    rfq_id: int,
    db: Session = Depends(get_db),
):
    if db.get(RFQ, rfq_id) is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    latest = get_latest_bids(db, rfq_id)
    ranks = calculate_ranks(latest)

    if not latest:
        return []

    suppliers = db.scalars(
        select(Supplier).where(
            Supplier.id.in_(list(latest))
        )
    ).all()

    supplier_names = {
        supplier.id: supplier.name
        for supplier in suppliers
    }

    results = []

    for supplier_id, rank in ranks.items():
        bid = latest[supplier_id]

        results.append(
            RankedBidResponse(
                **BidResponse.model_validate(bid).model_dump(),
                rank=rank,
                supplier_name=supplier_names[supplier_id],
            )
        )

    return results

@router.get(
    "/{rfq_id}/bids",
    response_model=list[BidResponse],
)
def get_bid_history(
    rfq_id: int,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    if db.get(RFQ, rfq_id) is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    statement = (
        select(Bid)
        .where(Bid.rfq_id == rfq_id)
        .order_by(Bid.id.desc())
        .limit(limit)
        .offset(offset)
    )

    return db.scalars(statement).all()

@router.get(
    "/{rfq_id}/bids",
    response_model=list[BidResponse],
)
def get_bid_history(
    rfq_id: int,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    if db.get(RFQ, rfq_id) is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    statement = (
        select(Bid)
        .where(Bid.rfq_id == rfq_id)
        .order_by(Bid.id.desc())
        .limit(limit)
        .offset(offset)
    )

    return db.scalars(statement).all()

@router.get(
    "/{rfq_id}/activity",
    response_model=list[ActivityLogResponse],
)
def get_activity(
    rfq_id: int,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    if db.get(RFQ, rfq_id) is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    statement = (
        select(ActivityLog)
        .where(ActivityLog.rfq_id == rfq_id)
        .order_by(ActivityLog.id.desc())
        .limit(limit)
        .offset(offset)
    )

    return db.scalars(statement).all()