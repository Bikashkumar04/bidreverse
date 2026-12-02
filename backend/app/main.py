from fastapi import FastAPI, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.routers.rfqs import router as rfq_router
from app.routers.suppliers import router as supplier_router
from app.routers.bids import router as bid_router

from app.database import get_db

app = FastAPI(title="British Auction RFQ")
app.include_router(rfq_router)
app.include_router(supplier_router)
app.include_router(bid_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/db")
def database_health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"database": "connected"}