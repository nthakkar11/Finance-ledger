# Finance Ledger API

A role-based finance backend built with **FastAPI**, **SQLModel**, and **SQLite**, designed around controlled access, ledger integrity, and operational clarity.

This project supports a multi-role finance dashboard where users authenticate with JWT, administrators manage users and ledger entries, analysts review platform-level financial activity, and viewers access only their own dashboard data.

---

## Overview

Finance Ledger API provides:

- JWT-based authentication
- Role-based access control for `VIEWER`, `ANALYST`, and `ADMIN`
- Immutable-style transaction reversal through counter-entries
- Administrative user management
- Temporary password generation for recovery flows
- Personal and platform dashboard summaries
- Active/inactive account handling with least-privilege reset on reactivation

The current implementation includes both backend APIs and a frontend client in the same repository.

---

## Core Design Principles

### Immutable Ledger Behavior

Transactions are not removed through the API.  
When an administrator calls `DELETE /transactions/{id}`, the system creates a new reversal transaction instead of deleting the original record.

The reversal entry:

- keeps the same amount
- uses the opposite transaction type
- sets `status` to `REVERSAL`
- stores the original transaction ID in `reference_txn_id`

This preserves ledger history while offsetting the original entry.

### Least-Privilege Access

The system enforces role-based restrictions across routes and dashboards:

- `VIEWER` has access only to personal dashboard data
- `ANALYST` has read-only visibility into the broader ledger and platform summaries
- `ADMIN` has operational control over users and transactions

### Controlled Transaction Creation

Transaction creation is **admin-only** in the current backend implementation.

Administrators must explicitly provide `target_user_id` when creating a transaction, including when booking a transaction for their own account.

### Account Recovery and Reactivation

Administrators can generate temporary passwords for active users.  
If an inactive user is reactivated, the system automatically:

- sets status back to `ACTIVE`
- resets the user role to `VIEWER`
- generates a new temporary password valid for 3 days

This protects against stale privilege restoration.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Backend Framework | FastAPI |
| ORM | SQLModel |
| Database | SQLite |
| ORM Core | SQLAlchemy |
| Validation | Pydantic |
| Authentication | JWT via `python-jose` |
| Password Hashing | `passlib[bcrypt]` |
| Multipart Support | `python-multipart` |
| Frontend | React + Vite |

---

## Project Structure

```text
app/
├── main.py
├── core/
│   ├── database.py
│   └── security.py
├── models/
│   ├── user.py
│   └── transaction.py
├── schemas/
│   ├── user_schema.py
│   ├── transaction_schema.py
│   └── dashboard_schema.py
├── services/
│   ├── user_service.py
│   ├── transaction_service.py
│   └── dashboard_service.py
└── routers/
    ├── auth_router.py
    ├── user_router.py
    ├── transaction_router.py
    └── dashboard_router.py

frontend/
├── src/
├── package.json
└── vite.config.js
```

---

## Roles and Access Model

| Capability | VIEWER | ANALYST | ADMIN |
|---|---|---|---|
| Register and log in | Yes | Yes | Yes |
| Change own password | Yes | Yes | Yes |
| Create transactions | No | No | Yes |
| List transactions | No | Yes | Yes |
| Get single transaction | No | Yes | Yes |
| Update transaction | No | No | Yes |
| Reverse transaction | No | No | Yes |
| View personal dashboard route | Yes | No | No |
| View analyst dashboard route | No | Yes | No |
| View admin dashboard route | No | No | Yes |
| View legacy personal summary | Yes | Yes | Yes |
| View global insights | Yes, restricted | Yes | Yes |
| Manage users | No | No | Yes |

### Role Notes

- `VIEWER` can access only personal dashboard-level data.
- `ANALYST` has read-only access to ledger-wide financial data.
- `ADMIN` controls transaction creation, updates, reversals, and user management.

---

## Authentication

Authentication is handled with bearer tokens.

### Login Flow

Users authenticate via `POST /auth/login` using:

- their permanent password, or
- a valid temporary password if one has been generated and has not expired

On success, the API returns:

- `access_token`
- `token_type`
- public user information

### Protected Routes

Protected endpoints require an `Authorization: Bearer <token>` header.

The backend validates the token and then loads the live user record from the database. Inactive users are denied access even if they hold a previously issued token.

---

## User Model

The user model includes:

- `id`
- `username`
- `email`
- `hashed_password`
- `role`
- `status`
- `temp_password_hash`
- `temp_password_expires_at`
- `created_at`
- `updated_at`

### User Statuses

- `ACTIVE`
- `INACTIVE`

### User Roles

- `VIEWER`
- `ANALYST`
- `ADMIN`

### Registration Defaults

New registrations are always created as:

- `role = VIEWER`
- `status = ACTIVE`

---

## Transaction Model

The transaction model includes:

- `id`
- `user_id`
- `amount`
- `type`
- `category`
- `date`
- `notes`
- `status`
- `reference_txn_id`
- `created_at`
- `created_by`

### Transaction Types

- `CREDIT`
- `DEBIT`

### Transaction Statuses

- `SUCCESS`
- `PENDING`
- `REVERSAL`

### Monetary Handling

Amounts use:

- `Decimal` in request/response and aggregation logic
- `Numeric(12, 2)` at the model/database level

---

## API Endpoints

## Authentication

### `POST /auth/register`

Create a new user account.

Behavior:

- validates username, email, and password
- creates the user with `VIEWER` role
- creates the user with `ACTIVE` status

### `POST /auth/login`

Authenticate a user and return a JWT access token.

Behavior:

- accepts permanent password
- accepts valid temporary password when available
- rejects inactive accounts

### `POST /auth/change-password`

Change the authenticated user’s password.

Behavior:

- accepts current permanent password or current valid temporary password
- clears temporary password data after successful change

---

## Transactions

### `POST /transactions`

Create a new transaction.

Access:

- `ADMIN` only

Behavior:

- requires `target_user_id`
- target user must exist
- target user must be active
- records the acting admin in `created_by`

### `GET /transactions`

List transactions with filtering and pagination.

Access:

- `ANALYST`
- `ADMIN`

Supported query parameters:

- `type`
- `category`
- `date_from`
- `date_to`
- `status`
- `page`
- `page_size`
- `user_id` for admin scoping

### `GET /transactions/{id}`

Get a single transaction by ID.

Access:

- `ANALYST`
- `ADMIN`

### `PUT /transactions/{id}`

Update an existing transaction.

Access:

- `ADMIN`

### `DELETE /transactions/{id}`

Reverse a transaction by creating an offsetting ledger entry.

Access:

- `ADMIN`

Behavior:

- original transaction remains intact
- reversal transaction uses opposite type
- reversal transaction links back to the original via `reference_txn_id`
- duplicate reversal attempts are rejected

---

## Dashboard Endpoints

## `GET /dashboard/viewer`

Access:

- `VIEWER`

Returns:

- personal net balance
- total credits
- total debits
- transaction count
- last 5 personal transactions

## `GET /dashboard/analyst`

Access:

- `ANALYST`

Returns:

- platform total credits
- platform total debits
- platform net balance
- total transaction count
- recent transactions across users
- monthly platform trends

## `GET /dashboard/admin`

Access:

- `ADMIN`

Returns:

- total users
- active users
- inactive users
- total transactions
- platform total credits
- platform total debits
- platform net balance
- recent transactions
- recent new users
- recently deactivated users
- monthly platform trends

## `GET /dashboard/personal`

Access:

- all authenticated users

Returns:

- personal financial summary
- personal recent activity
- personal category breakdown
- personal monthly trends

## `GET /dashboard/global-insights`

Access:

- all authenticated users

Returns platform-wide analytics.

Role behavior:

- `VIEWER` receives platform aggregates without populated per-user summaries
- `ANALYST` and `ADMIN` receive user summary data as well

---

## User Management Endpoints

All user management endpoints require `ADMIN`.

### `GET /users`

List all users.

### `GET /users/active`

List active users only.

Useful for selecting transaction targets in admin flows.

### `GET /users/{id}`

Get a user by ID.

### `PUT /users/{id}/role`

Update a user role.

Behavior:

- admins cannot change their own role

### `PUT /users/{id}/status`

Update a user’s status.

Behavior:

- admins cannot change their own status
- reactivating an inactive user resets role to `VIEWER`
- reactivating an inactive user generates a temporary password

### `POST /users/{id}/temp-password`

Generate a temporary password for an active user.

Behavior:

- available only for active accounts
- returns the generated temporary password and validity window

---

## Validation Rules

The current implementation enforces the following validation rules:

### User Validation

- username must be 3 to 50 characters
- username must contain only letters, numbers, or underscore
- password must be at least 8 characters
- email must be valid

### Transaction Validation

- amount must be greater than zero
- date cannot be in the future
- category cannot be blank
- `page` must be at least 1
- `page_size` must be between 1 and 100

---

## Health Check

### `GET /health`

Returns application health metadata.

Example response:

```json
{
  "status": "ok",
  "service": "Finance Ledger API",
  "version": "2.0.0"
}
```

---

## Configuration Notes

The current codebase uses in-code runtime configuration rather than environment-driven configuration.

Current values are defined directly in the backend:

- database URL: `sqlite:///./finance_ledger.db`
- JWT secret key: hardcoded in the security module
- access token expiry: 8 hours

This means `.env` files may exist in the repository, but the active runtime configuration is currently sourced from code.

---

## Local Development

## Backend

```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Available docs:

- `http://localhost:8000/docs`
- `http://localhost:8000/redoc`

## Frontend

```bash
cd frontend
npm install
npm run dev
```

---

## Summary

Finance Ledger API is a structured, role-aware financial backend focused on:

- clean separation of responsibilities
- explicit administrative control over ledger mutations
- reversal-based transaction correction
- secure authentication
- controlled user lifecycle management
- dashboard views tailored to role

It is well-suited for internal finance operations, audit-aware admin workflows, and dashboard-driven financial oversight.
