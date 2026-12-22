"""Skema Pydantic untuk autentikasi."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import UserRole


class LoginRequest(BaseModel):
    """Kredensial login pengguna."""

    model_config = ConfigDict(
        json_schema_extra={"example": {"username": "admin", "password": "admin123"}}
    )

    username: str = Field(..., min_length=1, max_length=50, description="Username akun")
    password: str = Field(..., min_length=1, description="Password akun")


class UserRead(BaseModel):
    """Data ringkas pengguna yang login."""

    id: int
    username: str
    role: UserRole
    nama_lengkap: str
    courier_id: int | None = Field(
        None, description="ID data kurir jika user adalah kurir yang tertaut"
    )


class LoginResponse(BaseModel):
    """Respons login berisi access token dan profil pengguna."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(..., description="Masa berlaku token dalam detik")
    expires_at: datetime
    user: UserRead


class MessageResponse(BaseModel):
    """Respons pesan umum."""

    message: str
