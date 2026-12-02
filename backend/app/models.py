from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, Numeric, func

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class RFQ(Base):
    __tablename__ = "rfqs"

    __table_args__ = (
        CheckConstraint(
            "initial_close_at > start_at",
            name="close_after_start",
        ),
        CheckConstraint(
            "forced_close_at > initial_close_at",
            name="forced_after_initial",
        ),
        CheckConstraint(
            "current_close_at >= initial_close_at "
            "AND current_close_at <= forced_close_at",
            name="current_close_within_bounds",
        ),
        CheckConstraint(
            "trigger_window_minutes > 0 AND extension_minutes > 0",
            name="positive_auction_windows",
        ),
        CheckConstraint(
            "extension_trigger IN "
            "('bid_received', 'any_rank_change', 'l1_change')",
            name="valid_extension_trigger",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
    )

    reference_id: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
    )

    name: Mapped[str] = mapped_column(String(200))

    start_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    initial_close_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    current_close_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    forced_close_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    service_date: Mapped[date] = mapped_column(Date)

    british_auction_enabled: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
    )

    trigger_window_minutes: Mapped[int] = mapped_column(
        Integer,
        default=10,
    )

    extension_minutes: Mapped[int] = mapped_column(
        Integer,
        default=5,
    )

    extension_trigger: Mapped[str] = mapped_column(
        String(30),
        default="bid_received",
    )


class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(String(200))


class Bid(Base):
    __tablename__ = "bids"

    __table_args__ = (
        CheckConstraint(
            "freight_charges >= 0 "
            "AND origin_charges >= 0 "
            "AND destination_charges >= 0",
            name="non_negative_charges",
        ),
        CheckConstraint(
            "freight_charges + origin_charges "
            "+ destination_charges > 0",
            name="positive_total_price",
        ),
        CheckConstraint(
            "transit_days > 0",
            name="positive_transit_days",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
    )

    rfq_id: Mapped[int] = mapped_column(
        ForeignKey("rfqs.id"),
        index=True,
    )

    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id"),
        index=True,
    )

    carrier_name: Mapped[str] = mapped_column(String(200))

    freight_charges: Mapped[Decimal] = mapped_column(
        Numeric(12, 2)
    )

    origin_charges: Mapped[Decimal] = mapped_column(
        Numeric(12, 2)
    )

    destination_charges: Mapped[Decimal] = mapped_column(
        Numeric(12, 2)
    )

    transit_days: Mapped[int] = mapped_column(Integer)

    valid_until: Mapped[date] = mapped_column(Date)

    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )

    @property
    def total_price(self) -> Decimal:
        return (
            self.freight_charges
            + self.origin_charges
            + self.destination_charges
        )


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
    )

    rfq_id: Mapped[int] = mapped_column(
        ForeignKey("rfqs.id"),
        index=True,
    )

    bid_id: Mapped[int | None] = mapped_column(
        ForeignKey("bids.id"),
        nullable=True,
    )

    event_type: Mapped[str] = mapped_column(String(50))

    reason: Mapped[str] = mapped_column(String(500))

    previous_close_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    new_close_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )