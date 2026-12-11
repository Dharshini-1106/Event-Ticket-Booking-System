from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pymongo.errors import PyMongoError

from app.dependencies import get_current_user
from app.schemas import BookingCancellationResponse, BookingHistoryResponse
from app.services.booking_history import (
    BookingAlreadyCancelled,
    BookingNotFound,
    BookingNotOwned,
    CancellationConflict,
    CancellationEventMissing,
    CancellationEventStarted,
    cancel_booking,
    list_user_bookings,
)

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


def _database(request: Request):
    database = request.app.state.database
    if database is None:
        raise HTTPException(status_code=503, detail="Booking service is temporarily unavailable.")
    return database


@router.get("/me", response_model=list[BookingHistoryResponse])
def get_my_bookings(
    request: Request,
    limit: int = Query(default=20, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        return list_user_bookings(
            _database(request), current_user["_id"], limit=limit, skip=skip
        )
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Booking history is temporarily unavailable."
        ) from exc


@router.post("/{booking_id}/cancel", response_model=BookingCancellationResponse)
def cancel_my_booking(
    booking_id: str,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    database = _database(request)
    mongo_client = request.app.state.mongo_client
    if mongo_client is None:
        raise HTTPException(status_code=503, detail="Booking service is temporarily unavailable.")

    try:
        booking = cancel_booking(
            mongo_client, database, booking_id=booking_id, user_id=current_user["_id"]
        )
    except BookingNotFound as exc:
        raise HTTPException(status_code=404, detail="Booking not found.") from exc
    except BookingNotOwned as exc:
        raise HTTPException(status_code=403, detail="You cannot cancel this booking.") from exc
    except BookingAlreadyCancelled as exc:
        raise HTTPException(status_code=409, detail="This booking has already been cancelled.") from exc
    except CancellationEventStarted as exc:
        raise HTTPException(
            status_code=409, detail="A booking cannot be cancelled after its event has started."
        ) from exc
    except CancellationEventMissing as exc:
        raise HTTPException(
            status_code=409, detail="The event for this booking is no longer available."
        ) from exc
    except CancellationConflict as exc:
        raise HTTPException(
            status_code=409, detail="This booking could not be cancelled safely."
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Booking cancellation is temporarily unavailable."
        ) from exc

    return BookingCancellationResponse(
        id=booking["_id"],
        event_id=booking["event_id"],
        ticket_quantity=booking["ticket_quantity"],
        status=booking["status"],
    )
