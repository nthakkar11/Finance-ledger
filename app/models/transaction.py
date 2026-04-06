"""
Transaction ORM model.

Design philosophy: This table is an IMMUTABLE ledger. Records are never
deleted or soft-deleted. Corrections are expressed as Reversal entries
linked via reference_txn_id, preserving the full audit trail.
"""
import uuid
from decimal import Decimal
from enum import Enum
from typing import Optional
from datetime import date, datetime, timezone

from sqlmodel import SQLModel, Field, Column
from sqlalchemy import Numeric, String, ForeignKey


class TransactionType(str, Enum):
    CREDIT = "CREDIT"   # Money in (income)
    DEBIT = "DEBIT"     # Money out (expense)


class TransactionStatus(str, Enum):
    SUCCESS = "SUCCESS"
    PENDING = "PENDING"
    REVERSAL = "REVERSAL"   # Auto-assigned to system-generated reversal entries


class Transaction(SQLModel, table=True):
    __tablename__ = "transactions"

    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)

    # Owner — every transaction belongs to a user
    user_id: str = Field(foreign_key="users.id", index=True)

    # Financial fields — Numeric(12,2) for precision; never float
    amount: Decimal = Field(
        sa_column=Column(Numeric(precision=12, scale=2), nullable=False)
    )

    type: TransactionType
    category: str = Field(max_length=100)
    date: date
    notes: Optional[str] = Field(default=None, max_length=500)
    status: TransactionStatus = Field(default=TransactionStatus.SUCCESS)

    # Links a reversal entry back to the original transaction it negates
    reference_txn_id: Optional[str] = Field(
        default=None,
        sa_column=Column(String, ForeignKey("transactions.id"), nullable=True),
    )

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    created_by: str = Field(description="User ID of the actor who created this entry")
