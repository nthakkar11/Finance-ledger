"""
Transaction Service — the core of the immutable payment ledger.

Key philosophy:
  In financial systems, transactions are immutable. Admins cannot delete them;
  they investigate and create reversal entries to maintain audit integrity.

  A "delete" request triggers a Reversal:
    - Original DEBIT $100  →  new CREDIT $100 (reference_txn_id = original.id)
    - Original CREDIT $100 →  new DEBIT  $100 (reference_txn_id = original.id)

  The Net Balance is computed by summing ALL entries (including reversals),
  so the ledger always balances without hiding any history.

RBAC summary:
  - VIEWER      → no transaction creation; 403 on transaction read endpoints
  - ANALYST     → no transaction creation; full read of all transactions
  - ADMIN       → full read + write; Admin-Proxy allows booking to any user
"""
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional

from fastapi import HTTPException, status
from sqlmodel import Session, select, func, col

from app.models.transaction import Transaction, TransactionType, TransactionStatus
from app.models.user import User, UserRole
from app.schemas.transaction_schema import (
    TransactionCreateRequest,
    TransactionUpdateRequest,
    TransactionFilterParams,
    TransactionResponse,
    PaginatedTransactionsResponse,
    ReversalResponse,
)

OPPOSITE_TYPE = {
    TransactionType.DEBIT: TransactionType.CREDIT,
    TransactionType.CREDIT: TransactionType.DEBIT,
}


def _txn_to_response(txn: Transaction, username: Optional[str] = None) -> TransactionResponse:
    """Convert ORM Transaction to response schema, optionally injecting username."""
    return TransactionResponse(
        id=txn.id,
        user_id=txn.user_id,
        username=username,
        amount=txn.amount,
        type=txn.type,
        category=txn.category,
        date=txn.date,
        notes=txn.notes,
        status=txn.status,
        reference_txn_id=txn.reference_txn_id,
        created_at=txn.created_at,
        created_by=txn.created_by,
    )


class TransactionService:

    # ── Create (Admin-Proxy aware) ────────────────────────────────────────────

    @staticmethod
    def create(
        request: TransactionCreateRequest,
        actor: User,
        session: Session,
    ) -> Transaction:
        """
        Create a new ledger entry.

        Admin-Proxy logic:
          - Only ADMIN users may create transactions.
          - ADMIN callers must supply target_user_id.
          - The target user must exist and be ACTIVE.
        """
        if actor.role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only ADMIN users can create transactions.",
            )

        if not request.target_user_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "ADMIN must supply target_user_id. "
                    "Use your own user ID to book against your own account."
                ),
            )

        # Validate the target user exists and is active
        target_user = session.get(User, request.target_user_id)
        if not target_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Target user '{request.target_user_id}' not found.",
            )
        from app.models.user import UserStatus
        if target_user.status != UserStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot book a transaction against an INACTIVE user '{target_user.username}'.",
            )
        owner_id = request.target_user_id

        txn = Transaction(
            user_id=owner_id,
            amount=request.amount,
            type=request.type,
            category=request.category,
            date=request.date,
            notes=request.notes,
            status=request.status,
            created_by=actor.id,
        )
        session.add(txn)
        session.commit()
        session.refresh(txn)
        return txn

    # ── Read (single) ─────────────────────────────────────────────────────────

    @staticmethod
    def get_by_id(txn_id: str, session: Session) -> Transaction:
        txn = session.get(Transaction, txn_id)
        if not txn:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Transaction '{txn_id}' not found.",
            )
        return txn

    @staticmethod
    def get_by_id_scoped(txn_id: str, requester: User, session: Session) -> TransactionResponse:
        """
        Returns a transaction scoped by RBAC:
          - VIEWER  → 403 always
          - ANALYST → any transaction in the ledger (read-only)
          - ADMIN   → any transaction in the ledger
        """
        if requester.role == UserRole.VIEWER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="VIEWER role does not have access to individual transaction records.",
            )

        txn = TransactionService.get_by_id(txn_id, session)

        username: Optional[str] = None
        if requester.role in (UserRole.ANALYST, UserRole.ADMIN):
            owner = session.get(User, txn.user_id)
            username = owner.username if owner else None

        return _txn_to_response(txn, username)

    # ── Read (paginated list with filters) ────────────────────────────────────

    @staticmethod
    def list_transactions(
        filters: TransactionFilterParams,
        session: Session,
        requester: User,
        user_id_filter: Optional[str] = None,
    ) -> PaginatedTransactionsResponse:
        """
        Lists transactions with filters and pagination.

        RBAC:
          - VIEWER      → 403
          - ANALYST     → all transactions (full ledger), username included
          - ADMIN       → all transactions; optionally scoped by user_id_filter
        """
        if requester.role == UserRole.VIEWER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="VIEWER role cannot access the transaction ledger.",
            )

        query = select(Transaction)

        # ADMIN can further filter by a specific user; ANALYST sees everything
        if requester.role == UserRole.ADMIN and user_id_filter:
            query = query.where(Transaction.user_id == user_id_filter)

        if filters.type:
            query = query.where(Transaction.type == filters.type)
        if filters.category:
            query = query.where(Transaction.category.ilike(f"%{filters.category}%"))
        if filters.date_from:
            query = query.where(Transaction.date >= filters.date_from)
        if filters.date_to:
            query = query.where(Transaction.date <= filters.date_to)
        if filters.status:
            query = query.where(Transaction.status == filters.status)

        # Total count (before pagination)
        count_query = select(func.count()).select_from(query.subquery())
        total = session.exec(count_query).one()

        # Paginated results
        offset = (filters.page - 1) * filters.page_size
        query = query.order_by(col(Transaction.date).desc()).offset(offset).limit(filters.page_size)
        items = session.exec(query).all()

        # Build username lookup for ANALYST / ADMIN
        include_username = requester.role in (UserRole.ANALYST, UserRole.ADMIN)
        user_map: dict[str, str] = {}
        if include_username:
            user_ids = list({t.user_id for t in items})
            if user_ids:
                users = session.exec(select(User).where(User.id.in_(user_ids))).all()
                user_map = {u.id: u.username for u in users}

        response_items = [
            _txn_to_response(txn, user_map.get(txn.user_id) if include_username else None)
            for txn in items
        ]

        return PaginatedTransactionsResponse(
            total=total,
            page=filters.page,
            page_size=filters.page_size,
            items=response_items,
        )

    # ── Update ────────────────────────────────────────────────────────────────

    @staticmethod
    def update(
        txn_id: str,
        request: TransactionUpdateRequest,
        actor: User,
        session: Session,
    ) -> Transaction:
        txn = TransactionService.get_by_id(txn_id, session)

        update_data = request.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(txn, field, value)

        session.add(txn)
        session.commit()
        session.refresh(txn)
        return txn

    # ── Reversal (Admin "Delete") ─────────────────────────────────────────────

    @staticmethod
    def reverse(
        txn_id: str,
        actor: User,
        session: Session,
    ) -> ReversalResponse:
        """
        Executes the immutable reversal flow.

        Rather than deleting the original entry, this creates a new
        counter-entry of the opposite type and equal amount, linked
        via reference_txn_id. Both entries remain visible in the ledger.

        Example:
          Original: DEBIT  $250.00 (Groceries)
          Reversal: CREDIT $250.00 (Groceries) → reference_txn_id = original.id
        """
        original = TransactionService.get_by_id(txn_id, session)

        # Guard: cannot reverse an already-reversed entry
        existing_reversal = session.exec(
            select(Transaction).where(Transaction.reference_txn_id == txn_id)
        ).first()
        if existing_reversal:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Transaction '{txn_id}' has already been reversed "
                    f"(reversal ID: {existing_reversal.id}). "
                    "Double reversals are not permitted."
                ),
            )

        reversal = Transaction(
            user_id=original.user_id,
            amount=original.amount,
            type=OPPOSITE_TYPE[original.type],
            category=original.category,
            date=original.date,
            notes=f"[SYSTEM REVERSAL] Original transaction {original.id} reversed by admin {actor.username}.",
            status=TransactionStatus.REVERSAL,
            reference_txn_id=original.id,
            created_by=actor.id,
        )

        session.add(reversal)
        session.commit()
        session.refresh(reversal)

        # Fetch owner username for the response
        owner = session.get(User, original.user_id)
        uname = owner.username if owner else None

        return ReversalResponse(
            message=(
                f"Reversal entry created. Original {original.type.value} of "
                f"{original.amount} has been offset by a new "
                f"{reversal.type.value} entry. Ledger audit trail preserved."
            ),
            original_transaction=_txn_to_response(original, uname),
            reversal_transaction=_txn_to_response(reversal, uname),
        )
