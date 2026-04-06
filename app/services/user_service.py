"""
User Service — encapsulates all business logic for user management.

Responsibilities:
  - User registration with default VIEWER role
  - Authentication (login)
  - Admin: role assignment, status toggling, temp password generation
  - Self-action guard: Admins cannot modify their own account
  - Least-privilege reset: Reactivating a user resets role to VIEWER
"""
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import HTTPException, status
from sqlmodel import Session, select

from app.core.security import hash_password, verify_password, generate_temp_password, create_access_token
from app.models.user import User, UserRole, UserStatus
from app.schemas.user_schema import (
    UserRegisterRequest,
    UserLoginRequest,
    UserRoleUpdateRequest,
    UserStatusUpdateRequest,
    TempPasswordResponse,
    TokenResponse,
    UserPublicResponse,
)

TEMP_PASSWORD_TTL_DAYS = 3


class UserService:

    # ── Registration ──────────────────────────────────────────────────────────

    @staticmethod
    def register(request: UserRegisterRequest, session: Session) -> User:
        # Uniqueness checks
        existing_username = session.exec(
            select(User).where(User.username == request.username)
        ).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '{request.username}' is already taken.",
            )

        existing_email = session.exec(
            select(User).where(User.email == request.email)
        ).first()
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Email '{request.email}' is already registered.",
            )

        user = User(
            username=request.username,
            email=request.email,
            hashed_password=hash_password(request.password),
            role=UserRole.VIEWER,      # Default: least privilege
            status=UserStatus.ACTIVE,
        )
        session.add(user)
        session.commit()
        session.refresh(user)
        return user

    # ── Authentication ────────────────────────────────────────────────────────

    @staticmethod
    def login(request: UserLoginRequest, session: Session) -> TokenResponse:
        user = session.exec(
            select(User).where(User.username == request.username)
        ).first()

        # Check permanent password
        password_valid = user and verify_password(request.password, user.hashed_password)

        # Check temp password (if set and not expired)
        temp_valid = False
        if user and user.temp_password_hash and user.temp_password_expires_at:
            now = datetime.now(timezone.utc)
            expiry = user.temp_password_expires_at
            # Normalize expiry to UTC-aware if naive
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=timezone.utc)
            if now < expiry and verify_password(request.password, user.temp_password_hash):
                temp_valid = True

        if not (password_valid or temp_valid):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )

        if user.status != UserStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is inactive. Contact an administrator.",
            )

        token = create_access_token(subject=user.id, role=user.role)
        return TokenResponse(
            access_token=token,
            user=UserPublicResponse.model_validate(user),
        )

    # ── Admin: List Users ─────────────────────────────────────────────────────

    @staticmethod
    def list_users(session: Session) -> List[User]:
        return session.exec(select(User)).all()

    @staticmethod
    def get_user_by_id(user_id: str, session: Session) -> User:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
        return user

    # ── Admin: Role Management ────────────────────────────────────────────────

    @staticmethod
    def update_role(
        target_user_id: str,
        request: UserRoleUpdateRequest,
        acting_admin: User,
        session: Session,
    ) -> User:
        UserService._guard_self_action(target_user_id, acting_admin)
        user = UserService.get_user_by_id(target_user_id, session)

        user.role = request.role
        user.updated_at = datetime.now(timezone.utc)
        session.add(user)
        session.commit()
        session.refresh(user)
        return user

    # ── Admin: Status Management (with Least-Privilege Reset) ─────────────────

    @staticmethod
    def update_status(
        target_user_id: str,
        request: UserStatusUpdateRequest,
        acting_admin: User,
        session: Session,
    ) -> dict:
        UserService._guard_self_action(target_user_id, acting_admin)
        user = UserService.get_user_by_id(target_user_id, session)

        temp_password_info: Optional[TempPasswordResponse] = None
        was_inactive = user.status == UserStatus.INACTIVE

        user.status = request.status
        user.updated_at = datetime.now(timezone.utc)

        # ── Least-Privilege Activation Reset ──────────────────────────────────
        # When an Admin reactivates a previously inactive user, the system
        # automatically resets the user's role to VIEWER (regardless of prior
        # role) and generates a new 3-day temporary password.
        # This prevents privilege escalation from stale role assignments.
        if request.status == UserStatus.ACTIVE and was_inactive:
            user.role = UserRole.VIEWER
            raw_temp = generate_temp_password()
            user.temp_password_hash = hash_password(raw_temp)
            user.temp_password_expires_at = datetime.now(timezone.utc) + timedelta(days=TEMP_PASSWORD_TTL_DAYS)
            temp_password_info = TempPasswordResponse(
                user_id=user.id,
                username=user.username,
                temp_password=raw_temp,
                expires_in_days=TEMP_PASSWORD_TTL_DAYS,
                message=(
                    "User reactivated. Role reset to VIEWER (least-privilege). "
                    "Provide the temporary password to the user for initial login."
                ),
            )

        session.add(user)
        session.commit()
        session.refresh(user)

        return {
            "user": user,
            "temp_password_info": temp_password_info,
        }

    # ── Admin: Temporary Password Generation ─────────────────────────────────

    @staticmethod
    def generate_temp_password_for_user(
        target_user_id: str,
        acting_admin: User,
        session: Session,
    ) -> TempPasswordResponse:
        user = UserService.get_user_by_id(target_user_id, session)

        if user.status != UserStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Temporary passwords can only be generated for ACTIVE users.",
            )

        raw_temp = generate_temp_password()
        user.temp_password_hash = hash_password(raw_temp)
        user.temp_password_expires_at = datetime.now(timezone.utc) + timedelta(days=TEMP_PASSWORD_TTL_DAYS)
        user.updated_at = datetime.now(timezone.utc)

        session.add(user)
        session.commit()

        return TempPasswordResponse(
            user_id=user.id,
            username=user.username,
            temp_password=raw_temp,
            expires_in_days=TEMP_PASSWORD_TTL_DAYS,
            message="Temporary password generated. Share securely with the user.",
        )

    # ── Guard: Prevent Self-Modification ──────────────────────────────────────

    @staticmethod
    def _guard_self_action(target_user_id: str, acting_admin: User) -> None:
        """
        Prevents an Admin from deactivating or role-changing their own account.
        This protects against accidental system lockout.
        """
        if target_user_id == acting_admin.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Self-modification is not allowed. An Admin cannot change "
                    "their own role or status to prevent system lockout."
                ),
            )

    # ── Change Password ───────────────────────────────────────────────────────

    @staticmethod
    def change_password(
        user: User,
        current_password: str,
        new_password: str,
        session: Session,
    ) -> dict:
        """
        Allows any authenticated user to set a new permanent password.

        Accepts current_password that matches EITHER:
          - the permanent hashed_password, OR
          - a valid (non-expired) temp_password_hash

        On success:
          - Sets hashed_password to the new password
          - Clears temp_password_hash and temp_password_expires_at
          - Returns a confirmation message
        """
        from app.core.security import hash_password, verify_password

        # Check permanent password
        permanent_ok = verify_password(current_password, user.hashed_password)

        # Check temp password (only if set and not expired)
        temp_ok = False
        if user.temp_password_hash and user.temp_password_expires_at:
            expiry = user.temp_password_expires_at
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) < expiry:
                temp_ok = verify_password(current_password, user.temp_password_hash)

        if not (permanent_ok or temp_ok):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Current password is incorrect.",
            )

        if current_password == new_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="New password must be different from the current password.",
            )

        # Set the new permanent password and clear temp fields
        user.hashed_password = hash_password(new_password)
        user.temp_password_hash = None
        user.temp_password_expires_at = None
        user.updated_at = datetime.now(timezone.utc)

        session.add(user)
        session.commit()

        return {"message": "Password changed successfully. You can now log in with your new password."}
