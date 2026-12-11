from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.errors import PyMongoError

from app.dependencies import get_current_user
from app.schemas import BookingCreateRequest, BookingResponse
from app.services.bookings import (
    BookingEventNotFound,
    BookingEventStarted,
    InsufficientEventSeats,
    create_booking,
)

router = APIRouter(prefix="/api/events", tags=["bookings"])


@router.post(
    "/{event_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED
)
def book_event(
    event_id: UUID,
    payload: BookingCreateRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
) -> BookingResponse:
    database = request.app.state.database
    mongo_client = request.app.state.mongo_client
    if database is None or mongo_client is None:
        raise HTTPException(status_code=503, detail="Booking service is temporarily unavailable.")

    try:
        booking = create_booking(
            mongo_client,
            database,
            event_id=str(event_id),
            user_id=current_user["_id"],
            ticket_quantity=payload.ticket_quantity,
        )
    except BookingEventNotFound as exc:
        raise HTTPException(status_code=404, detail="Event not found.") from exc
    except BookingEventStarted as exc:
        raise HTTPException(
            status_code=409, detail="Booking is closed because the event has already started."
        ) from exc
    except InsufficientEventSeats as exc:
        raise HTTPException(
            status_code=409, detail="Not enough available seats for this booking."
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Booking service is temporarily unavailable."
        ) from exc

    return BookingResponse(
        id=booking["_id"],
        user_id=booking["user_id"],
        event_id=booking["event_id"],
        ticket_quantity=booking["ticket_quantity"],
        ticket_price=booking["ticket_price"],
        total_price=booking["total_price"],
        booking_date=booking["booking_date"],
        status=booking["status"],
    )
