"""
Dashboard Router — role-specific summary endpoints.

New endpoints (role-specific, strict access):
  GET /dashboard/viewer    → VIEWER only
  GET /dashboard/analyst   → ANALYST only
  GET /dashboard/admin     → ADMIN only

Legacy endpoints (kept for backward compat / GlobalInsightsPage):
  GET /dashboard/personal         → all authenticated roles
  GET /dashboard/global-insights  → all authenticated roles
"""
from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.database import get_session
from app.core.security import get_current_user, require_role
from app.schemas.dashboard_schema import (
    ViewerDashboardResponse,
    AnalystDashboardResponse,
    AdminDashboardResponse,
    PersonalDashboardResponse,
    GlobalInsightsDashboardResponse,
)
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


# ── Role-specific endpoints ───────────────────────────────────────────────────

@router.get(
    "/viewer",
    response_model=ViewerDashboardResponse,
    summary="Viewer personal dashboard [VIEWER]",
    description=(
        "Returns the authenticated VIEWER's personal financial snapshot: "
        "net balance, total credits, total debits, and their last 5 transactions. "
        "**No platform-wide data. No other users' data.**"
    ),
)
def viewer_dashboard(
    session: Session = Depends(get_session),
    current_user=Depends(require_role("VIEWER")),
):
    return DashboardService.viewer_dashboard(current_user, session)


@router.get(
    "/analyst",
    response_model=AnalystDashboardResponse,
    summary="Analyst platform dashboard [ANALYST]",
    description=(
        "Returns platform-level financial aggregates and the last 10 transactions "
        "across all users (each enriched with `username`). "
        "**Read-only. No user management data (new/deactivated users).**"
    ),
)
def analyst_dashboard(
    session: Session = Depends(get_session),
    current_user=Depends(require_role("ANALYST")),
):
    return DashboardService.analyst_dashboard(session)


@router.get(
    "/admin",
    response_model=AdminDashboardResponse,
    summary="Admin full platform dashboard [ADMIN]",
    description=(
        "Full platform view: user counts (total/active/inactive), financial aggregates, "
        "last 10 transactions across all users, "
        "last 5 newly registered users, and last 5 recently deactivated users."
    ),
)
def admin_dashboard(
    session: Session = Depends(get_session),
    current_user=Depends(require_role("ADMIN")),
):
    return DashboardService.admin_dashboard(session)


# ── Legacy endpoints (do not remove — GlobalInsightsPage depends on these) ───

@router.get(
    "/personal",
    response_model=PersonalDashboardResponse,
    summary="Personal financial summary [All roles] — legacy",
    description=(
        "Returns the authenticated user's personal financial snapshot. "
        "Kept for backward compatibility."
    ),
)
def personal_dashboard(
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    return DashboardService.personal_dashboard(current_user, session)


@router.get(
    "/global-insights",
    response_model=GlobalInsightsDashboardResponse,
    summary="Global platform insights [All roles] — legacy",
    description=(
        "Platform-wide aggregates. "
        "VIEWER gets no `user_summaries`. ANALYST/ADMIN get full per-user breakdown. "
        "Used by the Global Insights page."
    ),
)
def global_insights(
    session: Session = Depends(get_session),
    current_user=Depends(get_current_user),
):
    return DashboardService.global_insights(session, current_user)
