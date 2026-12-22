"""Autentikasi sederhana berbasis token sesi acak dengan role-based access control.

Tidak ada API key atau secret yang di-hardcode:
- Token dibuat dengan ``secrets.token_urlsafe(32)`` (acak, 256-bit).
- Yang disimpan di tabel ``user_sessions`` hanya hash SHA-256 dari token.
- Token dikirim klien lewat header ``Authorization: Bearer <token>``.
"""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import User, UserRole, UserSession

SESSION_TTL_HOURS = 12

bearer_scheme = HTTPBearer(
    auto_error=False,
    description="Masukkan access token yang didapat dari POST /api/auth/login.",
)


def hash_token(token: str) -> str:
    """Hash token mentah dengan SHA-256 (hex) sebelum disimpan/dicocokkan."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _as_utc(value: datetime) -> datetime:
    """Pastikan datetime timezone-aware dalam UTC (aman untuk PostgreSQL maupun SQLite)."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def create_session(db: Session, user: User) -> tuple[str, UserSession]:
    """Buat token sesi baru untuk user, simpan hash-nya, dan kembalikan token mentah."""
    now = datetime.now(timezone.utc)

    # Bersihkan sesi yang sudah kedaluwarsa agar tabel tidak menumpuk.
    db.execute(delete(UserSession).where(UserSession.expires_at < now))

    raw_token = secrets.token_urlsafe(32)
    session = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=now + timedelta(hours=SESSION_TTL_HOURS),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return raw_token, session


def revoke_session(db: Session, session_id: int) -> None:
    """Cabut (hapus) sesi login berdasarkan id."""
    db.execute(delete(UserSession).where(UserSession.id == session_id))
    db.commit()


@dataclass(frozen=True)
class AuthContext:
    """Konteks autentikasi: user pemilik token dan record sesinya."""

    user: User
    session: UserSession


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_auth_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    """Validasi header Bearer token dan kembalikan AuthContext (atau 401)."""
    if (
        credentials is None
        or not credentials.credentials
        or credentials.scheme.lower() != "bearer"
    ):
        raise _unauthorized(
            "Token autentikasi tidak ditemukan. Sertakan header 'Authorization: Bearer <token>'."
        )

    session_obj = db.scalar(
        select(UserSession)
        .options(joinedload(UserSession.user))
        .where(UserSession.token_hash == hash_token(credentials.credentials))
    )
    if session_obj is None:
        raise _unauthorized("Token tidak valid. Silakan login kembali.")

    now = datetime.now(timezone.utc)
    if _as_utc(session_obj.expires_at) <= now:
        db.delete(session_obj)
        db.commit()
        raise _unauthorized("Sesi sudah kedaluwarsa. Silakan login kembali.")

    return AuthContext(user=session_obj.user, session=session_obj)


def get_current_user(context: AuthContext = Depends(get_auth_context)) -> User:
    """Dependency: kembalikan user yang sedang login."""
    return context.user


def require_roles(*allowed_roles: UserRole):
    """Factory dependency: batasi endpoint hanya untuk role tertentu (403 jika tidak sesuai)."""

    allowed_text = ", ".join(role.value for role in allowed_roles)

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Akses ditolak. Endpoint ini hanya dapat diakses oleh role: {allowed_text}."
                ),
            )
        return current_user

    return dependency


require_admin = require_roles(UserRole.ADMIN)
require_kurir = require_roles(UserRole.KURIR)
require_pelanggan = require_roles(UserRole.PELANGGAN)
