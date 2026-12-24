"""Koneksi database, session factory, dan base class ORM."""

from __future__ import annotations

from collections.abc import Generator

from fastapi import HTTPException, status
from sqlalchemy import MetaData, create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL

# Naming convention konsisten agar constraint/index mudah dikelola (dan siap untuk migrasi).
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

engine: Engine | None = None
SessionLocal: sessionmaker[Session] | None = None

if DATABASE_URL:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,  # menghindari error koneksi basi (Neon scale-to-zero / idle timeout)
        pool_recycle=300,
    )
    SessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )


class Base(DeclarativeBase):
    """Base class untuk seluruh model ORM."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def get_db() -> Generator[Session, None, None]:
    """Dependency FastAPI: menyediakan session database per request."""
    if SessionLocal is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Database belum dikonfigurasi. Atur environment variable DATABASE_URL "
                "(atau POSTGRES_URL) di pengaturan proyek Vercel, lalu redeploy."
            ),
        )

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
