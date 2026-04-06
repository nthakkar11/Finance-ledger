"""
Dashboard Service — aggregation and summary logic.

Three role-specific dashboard methods (new):
  viewer_dashboard   → VIEWER  : own balance + last 5 own transactions
  analyst_dashboard  → ANALYST : platform totals + recent ledger (no user mgmt)
  admin_dashboard    → ADMIN   : platform totals + ledger + user activity feed

Two legacy methods (kept for GlobalInsightsPage and /dashboard/personal):
  personal_dashboard → all roles (own data)
  global_insights    → all roles (platform aggregates, VIEWER gets no user_summaries)

All monetary arithmetic uses Python Decimal — float is absent from this file.
Net Balance = SUM(CREDITs) - SUM(DEBITs) including REVERSAL entries.
"""
from collections import defaultdict
from decimal import Decimal
from typing import List, Optional
from datetime import datetime, timezone, timedelta

from sqlmodel import Session, select

from app.models.transaction import Transaction, TransactionType
from app.models.user import User, UserStatus, UserRole
from app.schemas.dashboard_schema import (
    # shared primitives
    CategorySummary,
    MonthlyTrend,
    RecentActivity,
    RecentTransactionWithUser,
    RecentUserInfo,
    # role-specific
    ViewerDashboardResponse,
    AnalystDashboardResponse,
    AdminDashboardResponse,
    # legacy
    PersonalDashboardResponse,
    GlobalInsightsDashboardResponse,
    GlobalUserInsight,
)

ZERO = Decimal("0.00")


# ── Private aggregation helpers ───────────────────────────────────────────────

def _compute_net(transactions: List[Transaction]) -> dict:
    total_credits = ZERO
    total_debits = ZERO
    for txn in transactions:
        amt = Decimal(str(txn.amount))
        if txn.type == TransactionType.CREDIT:
            total_credits += amt
        else:
            total_debits += amt
    return {
        "total_credits": total_credits,
        "total_debits": total_debits,
        "net_balance": total_credits - total_debits,
    }


def _category_breakdown(transactions: List[Transaction]) -> List[CategorySummary]:
    buckets: dict[str, dict] = defaultdict(lambda: {"total": ZERO, "count": 0})
    for txn in transactions:
        amt = Decimal(str(txn.amount))
        buckets[txn.category]["total"] += amt
        buckets[txn.category]["count"] += 1
    return [
        CategorySummary(category=k, total=v["total"], transaction_count=v["count"])
        for k, v in sorted(buckets.items(), key=lambda x: x[1]["total"], reverse=True)
    ]


def _monthly_trends(transactions: List[Transaction]) -> List[MonthlyTrend]:
    monthly: dict[tuple, dict] = defaultdict(lambda: {"credits": ZERO, "debits": ZERO})
    for txn in transactions:
        key = (txn.date.year, txn.date.month)
        amt = Decimal(str(txn.amount))
        if txn.type == TransactionType.CREDIT:
            monthly[key]["credits"] += amt
        else:
            monthly[key]["debits"] += amt
    return [
        MonthlyTrend(
            year=k[0], month=k[1],
            total_credits=v["credits"],
            total_debits=v["debits"],
            net=v["credits"] - v["debits"],
        )
        for k in sorted(monthly.keys())
        for v in [monthly[k]]
    ]


def _recent_activity(transactions: List[Transaction], limit: int = 10) -> List[RecentActivity]:
    sorted_txns = sorted(transactions, key=lambda t: t.date, reverse=True)[:limit]
    return [
        RecentActivity(
            id=t.id,
            type=t.type.value,
            amount=Decimal(str(t.amount)),
            category=t.category,
            date=str(t.date),
            status=t.status.value,
        )
        for t in sorted_txns
    ]


def _recent_txns_with_user(
    transactions: List[Transaction],
    user_map: dict[str, str],
    limit: int = 10,
) -> List[RecentTransactionWithUser]:
    """Return the most recent N transactions enriched with username."""
    sorted_txns = sorted(transactions, key=lambda t: t.date, reverse=True)[:limit]
    return [
        RecentTransactionWithUser(
            id=t.id,
            user_id=t.user_id,
            username=user_map.get(t.user_id, "unknown"),
            type=t.type.value,
            amount=Decimal(str(t.amount)),
            category=t.category,
            date=str(t.date),
            status=t.status.value,
            reference_txn_id=t.reference_txn_id,
        )
        for t in sorted_txns
    ]


def _user_to_info(u: User) -> RecentUserInfo:
    return RecentUserInfo(
        user_id=u.id,
        username=u.username,
        email=u.email,
        role=u.role.value,
        status=u.status.value,
        created_at=u.created_at.strftime("%Y-%m-%d %H:%M") if u.created_at else "",
        updated_at=u.updated_at.strftime("%Y-%m-%d %H:%M") if u.updated_at else "",
    )


# ── DashboardService ──────────────────────────────────────────────────────────

class DashboardService:

    # ── NEW: Role-specific endpoints ──────────────────────────────────────────

    @staticmethod
    def viewer_dashboard(user: User, session: Session) -> ViewerDashboardResponse:
        """
        VIEWER dashboard — personal data only.
        Returns: balance, credits, debits, last 5 own transactions.
        No platform-wide data. No other users' data.
        """
        transactions = session.exec(
            select(Transaction).where(Transaction.user_id == user.id)
        ).all()

        totals = _compute_net(transactions)
        recent = _recent_activity(transactions, limit=5)

        return ViewerDashboardResponse(
            user_id=user.id,
            username=user.username,
            net_balance=totals["net_balance"],
            total_credits=totals["total_credits"],
            total_debits=totals["total_debits"],
            transaction_count=len(transactions),
            recent_transactions=recent,
        )

    @staticmethod
    def analyst_dashboard(session: Session) -> AnalystDashboardResponse:
        """
        ANALYST dashboard — platform financials + full ledger access.
        Returns: platform totals, recent 10 transactions (all users), monthly trends.
        No user management data (new users / deactivated users).
        Read-only — no write capability exposed here.
        """
        all_transactions = session.exec(select(Transaction)).all()
        platform_totals = _compute_net(all_transactions)
        platform_trends = _monthly_trends(all_transactions)

        # Build username lookup for recent transactions
        all_users = session.exec(select(User)).all()
        user_map = {u.id: u.username for u in all_users}

        recent = _recent_txns_with_user(all_transactions, user_map, limit=10)

        return AnalystDashboardResponse(
            total_transactions=len(all_transactions),
            platform_total_credits=platform_totals["total_credits"],
            platform_total_debits=platform_totals["total_debits"],
            platform_net_balance=platform_totals["net_balance"],
            recent_transactions=recent,
            monthly_platform_trends=platform_trends,
        )

    @staticmethod
    def admin_dashboard(session: Session) -> AdminDashboardResponse:
        """
        ADMIN dashboard — full platform view + user activity feed.
        Returns:
          - User counts (total, active, inactive)
          - Platform financial aggregates
          - Last 10 transactions across all users (with username)
          - Last 5 newly registered users
          - Last 5 recently deactivated users
          - Monthly platform trends
        """
        all_users = session.exec(select(User)).all()
        total_users = len(all_users)
        active_users = sum(1 for u in all_users if u.status == UserStatus.ACTIVE)
        inactive_users = total_users - active_users

        all_transactions = session.exec(select(Transaction)).all()
        platform_totals = _compute_net(all_transactions)
        platform_trends = _monthly_trends(all_transactions)

        user_map = {u.id: u.username for u in all_users}
        recent_txns = _recent_txns_with_user(all_transactions, user_map, limit=10)

        # Recent new users — last 5 registered, sorted newest first
        sorted_by_created = sorted(all_users, key=lambda u: u.created_at, reverse=True)
        recent_new_users = [_user_to_info(u) for u in sorted_by_created[:5]]

        # Recently deactivated — INACTIVE users, sorted by updated_at desc, limit 5
        inactive = [u for u in all_users if u.status == UserStatus.INACTIVE]
        sorted_inactive = sorted(inactive, key=lambda u: u.updated_at, reverse=True)
        recently_deactivated = [_user_to_info(u) for u in sorted_inactive[:5]]

        return AdminDashboardResponse(
            total_users=total_users,
            active_users=active_users,
            inactive_users=inactive_users,
            total_transactions=len(all_transactions),
            platform_total_credits=platform_totals["total_credits"],
            platform_total_debits=platform_totals["total_debits"],
            platform_net_balance=platform_totals["net_balance"],
            recent_transactions=recent_txns,
            recent_new_users=recent_new_users,
            recently_deactivated=recently_deactivated,
            monthly_platform_trends=platform_trends,
        )

    # ── LEGACY: kept for existing endpoints ───────────────────────────────────

    @staticmethod
    def personal_dashboard(user: User, session: Session) -> PersonalDashboardResponse:
        """Legacy: /dashboard/personal — own data, all roles."""
        transactions = session.exec(
            select(Transaction).where(Transaction.user_id == user.id)
        ).all()
        totals = _compute_net(transactions)
        return PersonalDashboardResponse(
            user_id=user.id,
            username=user.username,
            net_balance=totals["net_balance"],
            total_credits=totals["total_credits"],
            total_debits=totals["total_debits"],
            transaction_count=len(transactions),
            recent_activity=_recent_activity(transactions),
            category_breakdown=_category_breakdown(transactions),
            monthly_trends=_monthly_trends(transactions),
        )

    @staticmethod
    def global_insights(session: Session, requester: User) -> GlobalInsightsDashboardResponse:
        """Legacy: /dashboard/global-insights — used by GlobalInsightsPage."""
        active_users = session.exec(
            select(User).where(User.status == UserStatus.ACTIVE)
        ).all()
        all_transactions = session.exec(select(Transaction)).all()

        platform_totals = _compute_net(all_transactions)
        platform_top_categories = _category_breakdown(all_transactions)
        platform_trends = _monthly_trends(all_transactions)

        user_summaries: List[GlobalUserInsight] = []
        if requester.role in (UserRole.ANALYST, UserRole.ADMIN):
            txn_by_user: dict[str, list] = defaultdict(list)
            for txn in all_transactions:
                txn_by_user[txn.user_id].append(txn)
            for u in active_users:
                user_txns = txn_by_user.get(u.id, [])
                t = _compute_net(user_txns)
                user_summaries.append(
                    GlobalUserInsight(
                        user_id=u.id,
                        username=u.username,
                        net_balance=t["net_balance"],
                        total_credits=t["total_credits"],
                        total_debits=t["total_debits"],
                        transaction_count=len(user_txns),
                    )
                )
            user_summaries.sort(key=lambda x: x.net_balance, reverse=True)

        return GlobalInsightsDashboardResponse(
            total_active_users_analyzed=len(active_users),
            platform_total_credits=platform_totals["total_credits"],
            platform_total_debits=platform_totals["total_debits"],
            platform_net_balance=platform_totals["net_balance"],
            top_spending_categories=platform_top_categories[:10],
            user_summaries=user_summaries,
            monthly_platform_trends=platform_trends,
        )
