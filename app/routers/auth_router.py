"""
Auth Router — public endpoints for registration and login,
plus the authenticated change-password endpoint.
"""
from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.database import get_session
from app.core.security import get_current_user
from app.schemas.user_schema import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    UserPublicResponse,
    ChangePasswordRequest,
)
from app.services.user_service import UserService

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserPublicResponse,
    status_code=201,
    summary="Register a new user",
    description=(
        "Creates a new user account. All new users are assigned the **VIEWER** role "
        "and **ACTIVE** status by default (least-privilege registration)."
    ),
)
def register(request: UserRegisterRequest, session: Session = Depends(get_session)):
    user = UserService.register(request, session)
    return UserPublicResponse.model_validate(user)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Login and obtain a JWT token",
    description=(
        "Authenticates a user with their username and password (or a valid temporary password). "
        "Returns a Bearer JWT token valid for 8 hours."
    ),
)
def login(request: UserLoginRequest, session: Session = Depends(get_session)):
    return UserService.login(request, session)


@router.post(
    "/change-password",
    summary="Change own password [Authenticated]",
    description=(
        "Allows any authenticated user to set a new permanent password. \n\n"
        "Accepts the current permanent **or** a valid temporary password as `current_password`. "
        "On success the temporary password (if any) is invalidated immediately and the new "
        "permanent password takes effect. \n\n"
        "This is the intended flow after an admin generates a temporary password for a user."
    ),
)
def change_password(
    request: ChangePasswordRequest,
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    return UserService.change_password(
        current_user, request.current_password, request.new_password, session
    )
