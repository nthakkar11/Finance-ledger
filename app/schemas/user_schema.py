"""
Pydantic schemas for User request/response validation.
Keeps ORM model separate from API contract.
"""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, field_validator
import re

from app.models.user import UserRole, UserStatus


# ── Request Schemas ───────────────────────────────────────────────────────────

class UserRegisterRequest(BaseModel):
    username: str
    email: EmailStr
    password: str

    @field_validator("username")
    @classmethod
    def username_alphanumeric(cls, v: str) -> str:
        if not re.match(r"^[a-zA-Z0-9_]{3,50}$", v):
            raise ValueError("Username must be 3–50 alphanumeric characters or underscores.")
        return v

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters.")
        return v


class UserLoginRequest(BaseModel):
    username: str
    password: str


class UserRoleUpdateRequest(BaseModel):
    role: UserRole


class UserStatusUpdateRequest(BaseModel):
    status: UserStatus


# ── Response Schemas ──────────────────────────────────────────────────────────

class UserPublicResponse(BaseModel):
    id: str
    username: str
    email: str
    role: UserRole
    status: UserStatus
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublicResponse


class TempPasswordResponse(BaseModel):
    user_id: str
    username: str
    temp_password: str
    expires_in_days: int = 3
    message: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def new_password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("New password must be at least 8 characters.")
        return v
