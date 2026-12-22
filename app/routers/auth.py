"""Endpoint autentikasi: login, profil pengguna aktif, dan logout."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import (
    SESSION_TTL_HOURS,
    AuthContext,
    create_session,
    get_auth_context,
    get_current_user,
    revoke_session,
)
from app.database import get_db
from app.models import User
from app.schemas.auth import LoginRequest, LoginResponse, MessageResponse, UserRead
from app.security import verify_password
from app.services.serializers import user_to_read

router = APIRouter(prefix="/api/auth", tags=["Autentikasi"])


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="Login dan dapatkan access token sesuai role",
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    """Verifikasi username + password (bcrypt) lalu buat token sesi acak.

    Role pengguna (admin / kurir / pelanggan) ditentukan dari akun di database dan
    dipakai untuk membatasi akses endpoint. Token berlaku 12 jam dan hanya hash
    SHA-256-nya yang disimpan di database.
    """
    username = payload.username.strip()
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username atau password salah.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    raw_token, session = create_session(db, user)
    courier_id = user.courier.id if user.courier is not None else None
    return LoginResponse(
        access_token=raw_token,
        token_type="bearer",
        expires_in=SESSION_TTL_HOURS * 3600,
        expires_at=session.expires_at,
        user=user_to_read(user, courier_id=courier_id),
    )


@router.get(
    "/me",
    response_model=UserRead,
    summary="Info pengguna yang sedang login",
)
def me(current_user: User = Depends(get_current_user)) -> UserRead:
    """Kembalikan profil pengguna pemilik token yang sedang aktif."""
    return user_to_read(current_user)


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Logout dan cabut token sesi",
)
def logout(
    context: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Hapus sesi login sehingga token tidak dapat digunakan lagi."""
    revoke_session(db, context.session.id)
    return MessageResponse(message="Logout berhasil. Token sesi telah dicabut.")
