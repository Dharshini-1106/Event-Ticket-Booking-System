from datetime import datetime, timezone
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

EVENT_CATEGORIES = ("concert", "conference", "sports", "theatre", "workshop", "festival", "exhibition", "comedy_show")
EventCategory = Literal["concert", "conference", "sports", "theatre", "workshop", "festival", "exhibition", "comedy_show"]

class UserRegistrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1)
    email: EmailStr
    password: str = Field(min_length=8)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def require_nonblank_name(cls, value: str) -> str:
        if not value:
            raise ValueError("Name must not be empty.")
        return value

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str
    password: str

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class AccessTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: str


class EventCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_code: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    venue: str = Field(min_length=1, max_length=200)
    category: EventCategory
    event_date_time: datetime
    ticket_price: float = Field(ge=0, allow_inf_nan=False)
    total_seats: int = Field(gt=0, strict=True)

    @field_validator("event_code", mode="before")
    @classmethod
    def normalize_event_code(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("name", "venue", mode="before")
    @classmethod
    def trim_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("name", "venue")
    @classmethod
    def require_nonblank_text(cls, value: str) -> str:
        if not value:
            raise ValueError("This field must not be empty.")
        return value

    @field_validator("event_date_time")
    @classmethod
    def normalize_aware_datetime(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Event date and time must include a timezone.")
        return value.astimezone(timezone.utc)


class EventUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_code: str | None = Field(default=None, min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    venue: str | None = Field(default=None, min_length=1, max_length=200)
    category: EventCategory | None = None
    event_date_time: datetime | None = None
    ticket_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    total_seats: int | None = Field(default=None, gt=0, strict=True)

    @field_validator("event_code", mode="before")
    @classmethod
    def normalize_optional_event_code(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("name", "venue", mode="before")
    @classmethod
    def trim_optional_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("name", "venue")
    @classmethod
    def require_nonblank_optional_text(cls, value):
        if value is not None and not value:
            raise ValueError("This field must not be empty.")
        return value

    @field_validator("event_date_time")
    @classmethod
    def normalize_optional_aware_datetime(cls, value):
        if value is not None:
            if value.tzinfo is None or value.utcoffset() is None:
                raise ValueError("Event date and time must include a timezone.")
            return value.astimezone(timezone.utc)
        return value

    @model_validator(mode="after")
    def reject_empty_or_null_updates(self):
        if not self.model_fields_set:
            raise ValueError("At least one event field must be provided.")
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Updated event fields cannot be null.")
        return self


class AddSeatsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    additional_seats: int = Field(gt=0, strict=True)

class EventResponse(BaseModel):
    id: str
    event_code: str
    name: str
    venue: str
    category: str
    event_date_time: datetime
    ticket_price: float
    total_seats: int
    available_seats: int
    created_at: datetime


class BookingCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ticket_quantity: int = Field(
        ge=1,
        strict=True,
        validation_alias=AliasChoices("tickets", "ticket_quantity"),
    )


class BookingResponse(BaseModel):
    id: str
    user_id: str
    event_id: str
    ticket_quantity: int
    ticket_price: float
    total_price: float
    booking_date: datetime
    status: Literal["confirmed"]


class EventHistoryDetails(BaseModel):
    name: str
    venue: str
    category: str
    event_date_time: datetime


class BookingHistoryResponse(BaseModel):
    id: str
    event_id: str
    ticket_quantity: int
    ticket_price: float
    total_price: float
    booking_date: datetime
    status: Literal["confirmed", "cancelled"]
    event: EventHistoryDetails | None = None


class BookingCancellationResponse(BaseModel):
    id: str
    event_id: str
    ticket_quantity: int
    status: Literal["cancelled"]

class DashboardStatisticsResponse(BaseModel):
    total_users: int
    total_events: int
    upcoming_events: int
    total_bookings: int
    confirmed_bookings: int
    cancelled_bookings: int


class AdminUserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    created_at: datetime


class AdminBookingUser(BaseModel):
    name: str | None = None
    email: EmailStr | None = None


class AdminBookingResponse(BaseModel):
    id: str
    user_id: str
    event_id: str
    ticket_quantity: int
    ticket_price: float
    total_price: float
    booking_date: datetime
    status: Literal["confirmed", "cancelled"]
    event: EventHistoryDetails | None = None
    user: AdminBookingUser | None = None
