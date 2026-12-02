from datetime import date, datetime, timezone
from typing import Literal
from decimal import Decimal

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


class RFQCreate(BaseModel):
    reference_id: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=200)

    start_at: AwareDatetime
    initial_close_at: AwareDatetime
    forced_close_at: AwareDatetime

    service_date: date
    british_auction_enabled: bool = True

    trigger_window_minutes: int = Field(default=10, gt=0)
    extension_minutes: int = Field(default=5, gt=0)

    extension_trigger: Literal[
        "bid_received",
        "any_rank_change",
        "l1_change",
    ] = "bid_received"

    @field_validator("reference_id", "name")
    @classmethod
    def clean_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Must not be blank")

        return value

    @field_validator(
        "start_at",
        "initial_close_at",
        "forced_close_at",
    )
    @classmethod
    def convert_to_utc(cls, value: datetime) -> datetime:
        return value.astimezone(timezone.utc)

    @model_validator(mode="after")
    def validate_times(self):
        if self.initial_close_at <= self.start_at:
            raise ValueError("Bid close must be after bid start")

        if self.forced_close_at <= self.initial_close_at:
            raise ValueError(
                "Forced close must be after initial bid close"
            )

        return self


class RFQResponse(RFQCreate):
    
    model_config = ConfigDict(from_attributes=True)
    id: int
    current_close_at: datetime
    status: Literal[
        "scheduled",
        "active",
        "closed",
        "force_closed",
    ]

    current_lowest_bid: Decimal | None
    server_time: datetime

    

class SupplierCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Supplier name must not be blank")

        return value


class SupplierResponse(SupplierCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int

class BidCreate(BaseModel):
    supplier_id: int = Field(gt=0)
    carrier_name: str = Field(min_length=1, max_length=200)

    freight_charges: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    origin_charges: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    destination_charges: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    transit_days: int = Field(gt=0)
    valid_until: date

    @field_validator("carrier_name")
    @classmethod
    def validate_carrier_name(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Carrier name must not be blank")

        return value

    @model_validator(mode="after")
    def validate_total(self):
        total = (
            self.freight_charges
            + self.origin_charges
            + self.destination_charges
        )

        if total <= 0:
            raise ValueError("Total quote price must be positive")

        return self


class BidResponse(BidCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    rfq_id: int
    total_price: Decimal
    submitted_at: datetime


class RankedBidResponse(BidResponse):
    rank: int
    supplier_name: str


class ActivityLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    rfq_id: int
    bid_id: int | None
    event_type: str
    reason: str
    previous_close_at: datetime | None
    new_close_at: datetime | None
    created_at: datetime