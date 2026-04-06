"""
Pydantic schemas for dashboard summary responses.

Three role-specific dashboard tiers:
  ViewerDashboardResponse   → VIEWER only  (own data, 5 transactions)
  AnalystDashboardResponse  → ANALYST only (platform stats + ledger, no user mgmt)
  AdminDashboardResponse    → ADMIN only   (full platform + user activity)

Legacy schemas kept for GlobalInsightsPage compatibility.
"""
from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel


# ── Shared primitives ─────────────────────────────────────────────────────────

class CategorySummary(BaseModel):
    category: str
    total: Decimal
    transaction_count: int


class MonthlyTrend(BaseModel):
    year: int
    month: int
    total_credits: Decimal
    total_debits: Decimal
    net: Decimal


class RecentActivity(BaseModel):
    """Single transaction row — no username (used for personal/viewer views)."""
    id: str
    type: str
    amount: Decimal
    category: str
    date: str
    status: str


class RecentTransactionWithUser(BaseModel):
    """Single transaction row WITH owning username (analyst / admin views)."""
    id: str
    user_id: str
    username: str
    type: str
    amount: Decimal
    category: str
    date: str
    status: str
    reference_txn_id: Optional[str] = None


class RecentUserInfo(BaseModel):
    """Compact user snapshot for admin activity feed."""
    user_id: str
    username: str
    email: str
    role: str
    status: str
    created_at: str
    updated_at: str


# ── Role-specific dashboard responses ─────────────────────────────────────────

class ViewerDashboardResponse(BaseModel):
    """
    VIEWER only.
    Personal financial summary: balance, credits, debits, last 5 own transactions.
    No platform-wide data. No other users' data.
    """
    user_id: str
    username: str
    net_balance: Decimal
    total_credits: Decimal
    total_debits: Decimal
    transaction_count: int
    recent_transactions: List[RecentActivity]   # last 5, own account only


class AnalystDashboardResponse(BaseModel):
    """
    ANALYST only.
    Platform-level financials + full ledger access (read-only).
    No user management data (new/deactivated users).
    """
    total_transactions: int
    platform_total_credits: Decimal
    platform_total_debits: Decimal
    platform_net_balance: Decimal
    recent_transactions: List[RecentTransactionWithUser]   # last 10, all users
    monthly_platform_trends: List[MonthlyTrend]


class AdminDashboardResponse(BaseModel):
    """
    ADMIN only.
    Full platform financials + recent transactions + user activity feed.
    """
    # User counts
    total_users: int
    active_users: int
    inactive_users: int
    # Transaction aggregates
    total_transactions: int
    platform_total_credits: Decimal
    platform_total_debits: Decimal
    platform_net_balance: Decimal
    # Recent ledger activity (last 10, all users)
    recent_transactions: List[RecentTransactionWithUser]
    # User activity feed
    recent_new_users: List[RecentUserInfo]          # last 5 registered users
    recently_deactivated: List[RecentUserInfo]      # last 5 deactivated users
    # Trends
    monthly_platform_trends: List[MonthlyTrend]


# ── Legacy schemas (kept for GlobalInsightsPage compatibility) ─────────────────

class PersonalDashboardResponse(BaseModel):
    """Legacy: used by /dashboard/personal (all roles, own data)."""
    user_id: str
    username: str
    net_balance: Decimal
    total_credits: Decimal
    total_debits: Decimal
    transaction_count: int
    recent_activity: List[RecentActivity]
    category_breakdown: List[CategorySummary]
    monthly_trends: List[MonthlyTrend]


class GlobalUserInsight(BaseModel):
    user_id: str
    username: str
    net_balance: Decimal
    total_credits: Decimal
    total_debits: Decimal
    transaction_count: int


class GlobalInsightsDashboardResponse(BaseModel):
    """Legacy: used by /dashboard/global-insights (GlobalInsightsPage)."""
    total_active_users_analyzed: int
    platform_total_credits: Decimal
    platform_total_debits: Decimal
    platform_net_balance: Decimal
    top_spending_categories: List[CategorySummary]
    user_summaries: List[GlobalUserInsight]
    monthly_platform_trends: List[MonthlyTrend]
