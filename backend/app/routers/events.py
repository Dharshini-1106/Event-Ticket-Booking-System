from datetime import datetime, timezone
import re
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.dependencies import get_current_user, require_admin
from app.schemas import AddSeatsRequest, EventCreateRequest, EventResponse, EventUpdateRequest
from app.services.events import (
    SeatCapacityError, add_event_seats, delete_event, event_document, list_events, update_event,
)

router = APIRouter(prefix="/api/events", tags=["events"])


def _database(request: Request):
    database = request.app.state.database
    if database is None:
        raise HTTPException(status_code=503, detail="Event service is temporarily unavailable.")
    return database


def _response(document: dict) -> EventResponse:
    return EventResponse(
        id=document["_id"], event_code=document["event_code"], name=document["name"],
        venue=document["venue"], category=document["category"],
        event_date_time=document["event_date_time"], ticket_price=document["ticket_price"],
        total_seats=document["total_seats"], available_seats=document["available_seats"],
        created_at=document["created_at"],
    )


def _upcoming_query() -> dict:
    return {"event_date_time": {"$gt": datetime.now(timezone.utc)}}


def _paged(collection, query: dict, limit: int, skip: int) -> list[EventResponse]:
    try:
        return [_response(item) for item in list_events(collection, query, limit=limit, skip=skip)]
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Event service is temporarily unavailable.") from exc


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(payload: EventCreateRequest, request: Request, _: dict = Depends(require_admin)):
    database = _database(request)
    document = event_document(payload.model_dump())
    try:
        database["events"].insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="An event with this code already exists.") from exc
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Event service is temporarily unavailable.") from exc
    return _response(document)


@router.get("", response_model=list[EventResponse])
def get_events(
    request: Request, limit: int = Query(default=20, ge=1, le=100),
    skip: int = Query(default=0, ge=0), _: dict = Depends(get_current_user),
):
    return _paged(_database(request)["events"], _upcoming_query(), limit, skip)


@router.get("/search", response_model=list[EventResponse])
def search_events(
    request: Request, name: str | None = None, venue: str | None = None,
    category: Literal["concert", "conference", "sports", "theatre"] | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    limit: int = Query(default=20, ge=1, le=100), skip: int = Query(default=0, ge=0),
    _: dict = Depends(get_current_user),
):
    for value in (date_from, date_to):
        if value is not None and (value.tzinfo is None or value.utcoffset() is None):
            raise HTTPException(status_code=422, detail="Date filters must include a timezone.")
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="date_from must not be after date_to.")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(status_code=422, detail="min_price must not exceed max_price.")

    query = _upcoming_query()
    if name:
        query["name"] = {"$regex": re.escape(name), "$options": "i"}
    if venue:
        query["venue"] = {"$regex": re.escape(venue), "$options": "i"}
    if category:
        query["category"] = category
    if date_from or date_to:
        query["event_date_time"].update(
            ({"$gte": date_from.astimezone(timezone.utc)} if date_from else {})
            | ({"$lte": date_to.astimezone(timezone.utc)} if date_to else {})
        )
    if min_price is not None or max_price is not None:
        query["ticket_price"] = {}
        if min_price is not None:
            query["ticket_price"]["$gte"] = min_price
        if max_price is not None:
            query["ticket_price"]["$lte"] = max_price
    return _paged(_database(request)["events"], query, limit, skip)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: UUID,
    payload: AddSeatsRequest,
    request: Request,
    _: dict = Depends(require_admin),
):
    database = _database(request)
    try:
        updated = add_event_seats(
            database["events"], str(event_id), payload.additional_seats
        )
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503, detail="Event service is temporarily unavailable."
        ) from exc
    if updated is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return _response(updated)

@router.put("/{event_id}", response_model=EventResponse)
def put_event(
    event_id: UUID, payload: EventUpdateRequest, request: Request,
    _: dict = Depends(require_admin),
):
    database = _database(request)
    try:
        updated = update_event(database["events"], str(event_id), payload.model_dump(exclude_unset=True))
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="An event with this code already exists.") from exc
    except SeatCapacityError as exc:
        raise HTTPException(
            status_code=409,
            detail="Total seats cannot be lower than the number of tickets already booked.",
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Event service is temporarily unavailable.") from exc
    if updated is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return _response(updated)


@router.delete("/{event_id}")
def remove_event(event_id: UUID, request: Request, _: dict = Depends(require_admin)):
    database = _database(request)
    try:
        found, has_bookings = delete_event(database, str(event_id))
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Event service is temporarily unavailable.") from exc
    if not found:
        raise HTTPException(status_code=404, detail="Event not found.")
    if has_bookings:
        raise HTTPException(status_code=409, detail="Event cannot be deleted while bookings exist.")
    return {"message": "Event deleted successfully."}
