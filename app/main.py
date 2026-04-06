"""
Finance Ledger — FastAPI Application Entry Point.

Wires together all routers, configures exception handlers,
and initializes the database on startup.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from app.core.database import create_db_and_tables
from app.routers import auth_router, user_router, transaction_router, dashboard_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Creates all SQLModel tables on startup. No seed data is inserted."""
    create_db_and_tables()
    yield


app = FastAPI(
    title="Finance Ledger API",
    description="""
## Immutable Payment Ledger — Backend API

A mission-critical finance dashboard backend built on the principle that
**financial records are immutable**. Corrections are expressed as reversal
entries, never as deletions, preserving a complete audit trail.

### Role Hierarchy & Access Matrix

| Capability | VIEWER | ANALYST | ADMIN |
|---|---|---|---|
| Personal Dashboard | ✅ | ✅ | ✅ |
| Dashboard — Global Aggregates | ✅ | ✅ | ✅ |
| Dashboard — Per-user Breakdowns | ❌ | ✅ | ✅ |
| Read Transactions | ❌ 403 | ✅ All users + username | ✅ All users |
| Create Transactions | ❌ | ❌ | ✅ Any user (Admin-Proxy) |
| Edit / Reverse Transactions | ❌ | ❌ | ✅ |
| User Management | ❌ | ❌ | ✅ |

### Admin-Proxy Entry
When an ADMIN creates a transaction they must supply `target_user_id` in the
request body. The entry is booked against that user's account, not the admin's.
This is the mechanism for **manual ledger correction** and **account initialisation**.
Non-ADMIN callers cannot create transactions.

### Privacy vs. Oversight
VIEWERs can observe the system's financial health (total income / expenses / balance
across all users) without being able to identify which individual spent what.
ANALYSTs can drill into per-user breakdowns to perform behavioural analysis.
This distinction keeps data access proportionate to job function.

### Ledger Integrity
- `DELETE /transactions/{id}` creates a **Reversal Entry**, never drops a row.
- All monetary values use `Numeric(12,2)` — no floats anywhere.
- Reactivating an INACTIVE user triggers a **Least-Privilege Reset** (role → VIEWER + new temp password).
- Admins cannot modify their own account (self-action guard).

### Authentication
All protected endpoints require a **Bearer JWT** token obtained from `POST /auth/login`.
    """,
    version="2.0.0",
    contact={"name": "Finance Ledger API"},
    license_info={"name": "MIT"},
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ValidationError)
async def pydantic_validation_handler(request: Request, exc: ValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": exc.errors()},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal error occurred."},
    )


app.include_router(auth_router.router)
app.include_router(user_router.router)
app.include_router(transaction_router.router)
app.include_router(dashboard_router.router)


@app.get("/health", tags=["System"], summary="Health check")
def health_check():
    return {"status": "ok", "service": "Finance Ledger API", "version": "2.0.0"}
