"""Skema Pydantic untuk manajemen kurir."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models import CourierStatus


class CourierCreate(BaseModel):
    """Input pembuatan data kurir oleh Admin.

    Admin dapat menyertakan ``username`` dan ``password`` untuk sekaligus membuat
    akun login kurir (role kurir) yang tertaut ke data kurir tersebut.
    """

    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "nama_kurir": "Rizky Maulana",
                "status": "Tersedia",
                "total_antaran": 0,
                "username": "rizky",
                "password": "rahasia123",
            }
        },
    )

    nama_kurir: str = Field(..., min_length=1, max_length=100)
    status: CourierStatus = CourierStatus.TERSEDIA
    total_antaran: int = Field(0, ge=0)
    username: str | None = Field(
        None,
        min_length=3,
        max_length=50,
        pattern=r"^[A-Za-z0-9_.-]+$",
        description="Opsional: username akun login kurir",
    )
    password: str | None = Field(
        None,
        min_length=6,
        max_length=72,
        description="Wajib diisi jika username diisi (minimal 6 karakter)",
    )

    @model_validator(mode="after")
    def _validate_account_pair(self) -> "CourierCreate":
        if (self.username is None) != (self.password is None):
            raise ValueError(
                "username dan password harus diisi bersamaan atau dikosongkan keduanya."
            )
        return self


class CourierUpdate(BaseModel):
    """Input pembaruan data kurir oleh Admin (semua field opsional)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    nama_kurir: str | None = Field(None, min_length=1, max_length=100)
    status: CourierStatus | None = None
    total_antaran: int | None = Field(None, ge=0)


class CourierRead(BaseModel):
    """Data kurir beserta beban pengantaran aktif."""

    id: int
    user_id: int | None = None
    username: str | None = None
    nama_kurir: str
    status: CourierStatus
    total_antaran: int
    active_batches: int = Field(0, description="Jumlah batch berstatus Aktif")
    active_orders: int = Field(0, description="Jumlah pesanan belum Tiba pada batch aktif")
    created_at: datetime


class CourierDeleteResponse(BaseModel):
    message: str
    id: int
