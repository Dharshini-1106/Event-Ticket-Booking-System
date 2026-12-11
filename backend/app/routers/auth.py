from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.config import get_jwt_settings
from app.dependencies import get_current_user
from app.schemas import (
    AccessTokenResponse,
    LoginRequest,
    UserRegistrationRequest,
    UserResponse,
)
from app.security import verify_password
from app.services.users import register_user
from app.tokens import create_access_token

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def _authentication_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Authentication service is unavailable.",
    )


def _safe_user_response(user: dict) -> UserResponse:
    return UserResponse(
        id=user["_id"],
        name=user["name"],
        email=user["email"],
        role=user["role"],
    )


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

    return _safe_user_response(user)


@router.post("/login", response_model=AccessTokenResponse)
def login(payload: LoginRequest, request: Request) -> AccessTokenResponse:
    try:
        jwt_settings = get_jwt_settings()
    except RuntimeError as exc:
        raise _authentication_unavailable() from exc

    database = request.app.state.database
    if database is None:
        raise _authentication_unavailable()

    try:
        user = database["users"].find_one({"email": payload.email})
    except PyMongoError as exc:
        raise _authentication_unavailable() from exc

    if user is None or not verify_password(payload.password, user.get("password_hash")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(user["_id"], user["role"], jwt_settings)
    return AccessTokenResponse(access_token=access_token)


@router.get("/me", response_model=UserResponse)
def read_current_user(
    current_user: dict = Depends(get_current_user),
) -> UserResponse:
    return _safe_user_response(current_user)
