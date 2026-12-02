from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Supplier
from app.schemas import SupplierCreate, SupplierResponse


router = APIRouter(
    prefix="/api/suppliers",
    tags=["Suppliers"],
)


@router.post(
    "",
    response_model=SupplierResponse,
    status_code=201,
)
def create_supplier(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
):
    supplier = Supplier(name=payload.name)

    db.add(supplier)
    db.commit()
    db.refresh(supplier)

    return supplier


@router.get("", response_model=list[SupplierResponse])
def list_suppliers(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    statement = (
        select(Supplier)
        .order_by(Supplier.id)
        .limit(limit)
        .offset(offset)
    )

    return db.scalars(statement).all()