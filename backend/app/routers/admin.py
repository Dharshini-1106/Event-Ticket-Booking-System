from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pymongo.errors import PyMongoError

from app.dependencies import require_admin
from app.schemas import (
    AdminBookingResponse,
    AdminUserResponse,
    DashboardStatisticsResponse,
    EventHistoryDetails,
    EventResponse,
)
from app.services.admin import (
    get_dashboard_statistics,
    list_admin_bookings,
    list_all_admin_events,
    list_registered_users,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _database(request: Request):
    database = request.app.state.database
    if database is None:
        raise HTTPException(status_code=503, detail="Admin service is temporarily unavailable.")
    return database


def _event_response(document: dict) -> EventResponse:
    return EventResponse(
        id=document["_id"],
        event_code=document["event_code"],
        name=document["name"],
        venue=document["venue"],
        category=document["category"],
        event_date_time=document["event_date_time"],
        ticket_price=document["ticket_price"],
        total_seats=document["total_seats"],
        available_seats=document["available_seats"],
        created_at=document["created_at"],
    )


def _booking_response(document: dict) -> AdminBookingResponse:
    event = EventHistoryDetails(**document["event"]) if document["event"] is not None else None
    return AdminBookingResponse(
        id=document["id"],
        user_id=document["user_id"],
        event_id=document["event_id"],
        ticket_quantity=document["ticket_quantity"],
        ticket_price=document["ticket_price"],
        total_price=document["total_price"],
        booking_date=document["booking_date"],
        status=document["status"],
        event=event,
        user=document["user"],
    )


def _admin_user_response(document: dict) -> AdminUserResponse:
    return AdminUserResponse(
        id=document["_id"],
        name=document["name"],
        email=document["email"],
        created_at=document["created_at"],
    )


@router.get("/dashboard", response_model=DashboardStatisticsResponse)
def get_admin_dashboard(
    request: Request,
    _: dict = Depends(require_admin),
) -> DashboardStatisticsResponse:
    try:
        return DashboardStatisticsResponse(**get_dashboard_statistics(_database(request)))
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Admin dashboard is temporarily unavailable."
        ) from exc


@router.get("/events", response_model=list[EventResponse])
def get_all_admin_events(
    request: Request,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    _: dict = Depends(require_admin),
) -> list[EventResponse]:
    try:
        events = list_all_admin_events(_database(request), page=page, limit=limit)
        return [_event_response(event) for event in events]
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Event service is temporarily unavailable."
        ) from exc


@router.get("/bookings", response_model=list[AdminBookingResponse])
def get_all_admin_bookings(
    request: Request,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    _: dict = Depends(require_admin),
) -> list[AdminBookingResponse]:
    try:
        bookings = list_admin_bookings(_database(request), page=page, limit=limit)
        return [_booking_response(booking) for booking in bookings]
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Booking service is temporarily unavailable."
        ) from exc


@router.get("/users", response_model=list[AdminUserResponse])
def get_registered_users(
    request: Request,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    _: dict = Depends(require_admin),
) -> list[AdminUserResponse]:
    try:
        users = list_registered_users(_database(request), page=page, limit=limit)
        return [_admin_user_response(user) for user in users]
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="User service is temporarily unavailable."
        ) from exc

