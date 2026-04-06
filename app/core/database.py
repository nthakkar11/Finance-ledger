"""
Core configuration, database engine, and session management.
"""
from sqlmodel import SQLModel, create_engine, Session
from typing import Generator

DATABASE_URL = "sqlite:///./finance_ledger.db"

# connect_args required for SQLite to work with FastAPI's async context
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)


def create_db_and_tables() -> None:
    """Initialize all tables defined via SQLModel metadata."""
    SQLModel.metadata.create_all(engine)


def get_session() -> Generator[Session, None, None]:
    """Dependency-injectable database session."""
    with Session(engine) as session:
        yield session
