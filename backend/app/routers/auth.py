from fastapi import APIRouter, HTTPException, Request, status
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.schemas import UserRegistrationRequest, UserResponse
from app.services.users import register_user

router = APIRouter(prefix="/api/auth", tags=["authentication"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(payload: UserRegistrationRequest, request: Request) -> UserResponse:
    database = request.app.state.database
    if database is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="User registration is unavailable because the database is not configured.",
        )

    try:
        user = register_user(
            database["users"],
            name=payload.name,
            email=str(payload.email),
            password=payload.password,
        )
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="User registration is temporarily unavailable.",
        ) from exc

    return UserResponse(
        id=user["_id"],
        name=user["name"],
        email=user["email"],
        role=user["role"],
    )
