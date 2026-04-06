"""
Pydantic schemas for Transaction request/response validation.

Key rules enforced here:
  - Amounts must be positive and use Decimal (never float)
  - Transaction dates cannot be in the future
  - Type must be a valid TransactionType enum value
  - target_user_id is only honoured when the caller is ADMIN (enforced in router)
"""
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, field_validator

from app.models.transaction import TransactionType, TransactionStatus


# ── Request Schemas ───────────────────────────────────────────────────────────

class TransactionCreateRequest(BaseModel):
    amount: Decimal
    type: TransactionType
    category: str
    date: date
    notes: Optional[str] = None
    status: TransactionStatus = TransactionStatus.SUCCESS

    # Admin-Proxy field: when provided by an ADMIN, the transaction is booked
    # against this user instead of the admin's own account.
    # For non-ADMIN callers this field is silently ignored.
    target_user_id: Optional[str] = None

    @field_validator("amount")
    @classmethod
    def amount_must_be_positive(cls, v: Decimal) -> Decimal:
        if v <= Decimal("0"):
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)

    @field_validator("date")
    @classmethod
    def date_cannot_be_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("Transaction date cannot be in the future.")
        return v

    @field_validator("category")
    @classmethod
    def category_not_empty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Category cannot be empty.")
        return v


class TransactionUpdateRequest(BaseModel):
    amount: Optional[Decimal] = None
    type: Optional[TransactionType] = None
    category: Optional[str] = None
    date: Optional[date] = None
    notes: Optional[str] = None
    status: Optional[TransactionStatus] = None

    @field_validator("amount")
    @classmethod
    def amount_must_be_positive(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v <= Decimal("0"):
            raise ValueError("Amount must be greater than zero.")
        if v is not None:
            return round(v, 2)
        return v

    @field_validator("date")
    @classmethod
    def date_cannot_be_future(cls, v: Optional[date]) -> Optional[date]:
        if v is not None and v > date.today():
            raise ValueError("Transaction date cannot be in the future.")
        return v


class TransactionFilterParams(BaseModel):
    """Query filter parameters for listing transactions."""
    type: Optional[TransactionType] = None
    category: Optional[str] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    status: Optional[TransactionStatus] = None
    page: int = 1
    page_size: int = 20

    @field_validator("page")
    @classmethod
    def page_positive(cls, v: int) -> int:
        if v < 1:
            raise ValueError("Page must be >= 1.")
        return v

    @field_validator("page_size")
    @classmethod
    def page_size_valid(cls, v: int) -> int:
        if not (1 <= v <= 100):
            raise ValueError("page_size must be between 1 and 100.")
        return v


# ── Response Schemas ──────────────────────────────────────────────────────────

class TransactionResponse(BaseModel):
    id: str
    user_id: str
    username: Optional[str] = None   # Populated for ANALYST / ADMIN reads
    amount: Decimal
    type: TransactionType
    category: str
    date: date
    notes: Optional[str]
    status: TransactionStatus
    reference_txn_id: Optional[str]
    created_at: datetime
    created_by: str

    model_config = {"from_attributes": True}


class ReversalResponse(BaseModel):
    message: str
    original_transaction: TransactionResponse
    reversal_transaction: TransactionResponse


class PaginatedTransactionsResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[TransactionResponse]
