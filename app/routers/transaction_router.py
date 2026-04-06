"""
Transaction Router — CRUD operations on the immutable ledger.

Access Matrix:
  POST   /transactions              → ADMIN only
                                      ADMIN: must supply target_user_id (Admin-Proxy)
  GET    /transactions              → ANALYST / ADMIN only (VIEWER → 403)
                                      ANALYST: full ledger, all users, read-only
                                      ADMIN:   full ledger; optional ?user_id filter
  GET    /transactions/{id}         → ANALYST / ADMIN only (VIEWER → 403)
  PUT    /transactions/{id}         → ADMIN only
  DELETE /transactions/{id}         → ADMIN only → triggers REVERSAL (not deletion)
"""
from typing import Optional
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app.core.database import get_session
from app.core.security import get_current_user, require_role
from app.models.transaction import TransactionType, TransactionStatus
from app.models.user import UserRole
from app.schemas.transaction_schema import (
    TransactionCreateRequest,
    TransactionUpdateRequest,
    TransactionFilterParams,
    TransactionResponse,
    PaginatedTransactionsResponse,
    ReversalResponse,
)
from app.services.transaction_service import TransactionService

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.post(
    "",
    response_model=TransactionResponse,
    status_code=201,
    summary="Create a transaction [ADMIN]",
    description=(
        "Creates a new financial record. Amount must be positive and date cannot be in the future.\n\n"
        "**ADMIN only**: callers must supply `target_user_id` in the request body "
        "to specify which active user account this entry is booked against. "
        "This is the mechanism for manual ledger correction and account initialisation.\n\n"
        "**VIEWER** and **ANALYST** callers are rejected with 403 Forbidden."
    ),
)
def create_transaction(
    request: TransactionCreateRequest,
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    txn = TransactionService.create(request, current_user, session)
    # Populate username in response for ADMIN / ANALYST
    from app.models.user import User
    owner = session.get(User, txn.user_id)
    from app.services.transaction_service import _txn_to_response
    username = owner.username if owner and current_user.role != UserRole.VIEWER else None
    return _txn_to_response(txn, username)


@router.get(
    "",
    response_model=PaginatedTransactionsResponse,
    summary="List transactions [ANALYST/ADMIN]",
    description=(
        "Returns a paginated, filtered list of transactions.\n\n"
        "**VIEWER**: blocked — returns 403 Forbidden.\n\n"
        "**ANALYST**: full read of the entire ledger across all users; "
        "each record includes the owning `username` for behavioural analysis.\n\n"
        "**ADMIN**: full ledger; optionally pass `?user_id=<id>` to scope to one user."
    ),
)
def list_transactions(
    type: Optional[TransactionType] = None,
    category: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    status: Optional[TransactionStatus] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: Optional[str] = Query(None, description="[ADMIN only] Scope results to a specific user."),
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    filters = TransactionFilterParams(
        type=type,
        category=category,
        date_from=date_from,
        date_to=date_to,
        status=status,
        page=page,
        page_size=page_size,
    )
    return TransactionService.list_transactions(filters, session, current_user, user_id)


@router.get(
    "/{txn_id}",
    response_model=TransactionResponse,
    summary="Get a transaction by ID [ANALYST/ADMIN]",
    description=(
        "**VIEWER**: blocked — returns 403 Forbidden.\n\n"
        "**ANALYST / ADMIN**: can access any transaction in the ledger."
    ),
)
def get_transaction(
    txn_id: str,
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    return TransactionService.get_by_id_scoped(txn_id, current_user, session)


@router.put(
    "/{txn_id}",
    response_model=TransactionResponse,
    summary="Update a transaction [ADMIN]",
    description="Partially updates a transaction. All fields are optional.",
)
def update_transaction(
    txn_id: str,
    request: TransactionUpdateRequest,
    session: Session = Depends(get_session),
    admin=Depends(require_role("ADMIN")),
):
    txn = TransactionService.update(txn_id, request, admin, session)
    from app.models.user import User
    from app.services.transaction_service import _txn_to_response
    owner = session.get(User, txn.user_id)
    return _txn_to_response(txn, owner.username if owner else None)


@router.delete(
    "/{txn_id}",
    response_model=ReversalResponse,
    summary="Reverse a transaction [ADMIN] — creates a counter-entry",
    description=(
        "**This does NOT delete the record.** In line with the immutable ledger philosophy, "
        "this endpoint creates a Reversal Entry of the opposite type and equal amount, "
        "linked via `reference_txn_id`. Both entries remain in the ledger. "
        "Double reversals on the same transaction are rejected (409 Conflict)."
    ),
)
def reverse_transaction(
    txn_id: str,
    session: Session = Depends(get_session),
    admin=Depends(require_role("ADMIN")),
):
    return TransactionService.reverse(txn_id, admin, session)
