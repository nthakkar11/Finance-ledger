"""
User Management Router.

Access Matrix:
  GET  /users              → ADMIN only (list all users)
  GET  /users/active       → ADMIN only (list ACTIVE users — for target_user_id dropdown)
  GET  /users/{id}         → ADMIN only
  PUT  /users/{id}/role    → ADMIN only
  PUT  /users/{id}/status  → ADMIN only (triggers Least-Privilege Reset on reactivation)
  POST /users/{id}/temp-password → ADMIN only
"""
from fastapi import APIRouter, Depends
from sqlmodel import Session, select
from typing import List

from app.core.database import get_session
from app.core.security import require_role
from app.models.user import User, UserStatus
from app.schemas.user_schema import (
    UserPublicResponse,
    UserRoleUpdateRequest,
    UserStatusUpdateRequest,
    TempPasswordResponse,
)
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["User Management"])

AdminRequired = Depends(require_role("ADMIN"))


@router.get(
    "",
    response_model=List[UserPublicResponse],
    summary="List all users [ADMIN]",
)
def list_users(
    session: Session = Depends(get_session),
    admin=AdminRequired,
):
    return UserService.list_users(session)


@router.get(
    "/active",
    response_model=List[UserPublicResponse],
    summary="List all ACTIVE users [ADMIN]",
    description=(
        "Returns only ACTIVE users. Intended to populate the `target_user_id` "
        "dropdown when an Admin creates a transaction via the Admin-Proxy flow."
    ),
)
def list_active_users(
    session: Session = Depends(get_session),
    admin=AdminRequired,
):
    users = session.exec(select(User).where(User.status == UserStatus.ACTIVE)).all()
    return users


@router.get(
    "/{user_id}",
    response_model=UserPublicResponse,
    summary="Get a user by ID [ADMIN]",
)
def get_user(
    user_id: str,
    session: Session = Depends(get_session),
    admin=AdminRequired,
):
    return UserService.get_user_by_id(user_id, session)


@router.put(
    "/{user_id}/role",
    response_model=UserPublicResponse,
    summary="Update a user's role [ADMIN]",
    description=(
        "Assigns a new role to the target user. "
        "**Self-action guard**: An Admin cannot change their own role."
    ),
)
def update_role(
    user_id: str,
    request: UserRoleUpdateRequest,
    session: Session = Depends(get_session),
    admin=Depends(require_role("ADMIN")),
):
    user = UserService.update_role(user_id, request, admin, session)
    return UserPublicResponse.model_validate(user)


@router.put(
    "/{user_id}/status",
    summary="Update a user's status [ADMIN]",
    description=(
        "Activates or deactivates a user. "
        "**Least-Privilege Reset**: Reactivating an INACTIVE user automatically resets "
        "their role to VIEWER and generates a new 3-day temporary password. "
        "**Self-action guard**: An Admin cannot deactivate their own account."
    ),
)
def update_status(
    user_id: str,
    request: UserStatusUpdateRequest,
    session: Session = Depends(get_session),
    admin=Depends(require_role("ADMIN")),
):
    result = UserService.update_status(user_id, request, admin, session)
    user_data = UserPublicResponse.model_validate(result["user"])
    response = {"user": user_data}
    if result["temp_password_info"]:
        response["least_privilege_reset"] = result["temp_password_info"]
    return response


@router.post(
    "/{user_id}/temp-password",
    response_model=TempPasswordResponse,
    summary="Generate a temporary password for a user [ADMIN]",
    description=(
        "Generates a secure 3-day temporary password for account recovery. "
        "The temporary password can be used for login alongside the permanent password. "
        "Only works for ACTIVE users."
    ),
)
def generate_temp_password(
    user_id: str,
    session: Session = Depends(get_session),
    admin=Depends(require_role("ADMIN")),
):
    return UserService.generate_temp_password_for_user(user_id, admin, session)
