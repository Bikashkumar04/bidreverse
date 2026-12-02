from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from datetime import datetime, timezone

from app.services.bidding import get_latest_bids
from app.database import get_db
from app.models import RFQ
from app.schemas import RFQCreate, RFQResponse

router = APIRouter(
    prefix="/api/rfqs",
    tags=["RFQs"],
)


@router.post(
    "",
    response_model=RFQResponse,
    status_code=201,
)
def create_rfq(
    payload: RFQCreate,
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(RFQ).where(
            RFQ.reference_id == payload.reference_id
        )
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="RFQ reference already exists",
        )

    rfq = RFQ(
        **payload.model_dump(),
        current_close_at=payload.initial_close_at,
    )

    db.add(rfq)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="RFQ could not be created due to a database constraint",
        )

    db.refresh(rfq)

    return build_rfq_response(rfq, db)

@router.get("", response_model=list[RFQResponse])
def list_rfqs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    statement = (
        select(RFQ)
        .order_by(RFQ.id.desc())
        .limit(limit)
        .offset(offset)
    )

    rfqs = db.scalars(statement).all()

    return [
        build_rfq_response(rfq, db)
        for rfq in rfqs
    ]


@router.get("/{rfq_id}", response_model=RFQResponse)
def get_rfq(
    rfq_id: int,
    db: Session = Depends(get_db),
):
    rfq = db.get(RFQ, rfq_id)

    if rfq is None:
        raise HTTPException(
            status_code=404,
            detail="RFQ not found",
        )

    return build_rfq_response(rfq, db)

def build_rfq_response(
    rfq: RFQ,
    db: Session,
) -> RFQResponse:
    now = datetime.now(timezone.utc)

    if now < rfq.start_at:
        status = "scheduled"

    elif now < rfq.current_close_at:
        status = "active"

    elif rfq.current_close_at == rfq.forced_close_at:
        status = "force_closed"

    else:
        status = "closed"

    latest_bids = get_latest_bids(db, rfq.id)

    lowest = min(
        (bid.total_price for bid in latest_bids.values()),
        default=None,
    )

    data = {
        field: getattr(rfq, field)
        for field in RFQCreate.model_fields
    }

    return RFQResponse(
        **data,
        id=rfq.id,
        current_close_at=rfq.current_close_at,
        status=status,
        current_lowest_bid=lowest,
        server_time=now,
    )