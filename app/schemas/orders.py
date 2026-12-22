"""Skema Pydantic untuk pesanan (orders) dan tracking."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import BatchStatus, OrderStatus, RiskLabel


class OrderCreate(BaseModel):
    """Input pembuatan pesanan oleh Admin (ETA dihitung otomatis oleh AI)."""

    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "customer_name": "Rina Wijaya",
                "menu_summary": "Pizza Pepperoni Large + 2x Cola",
                "zona": "Utara",
                "jarak_km": 3.4,
                "cuaca": 0,
                "jam_sibuk": 1,
                "antrean_dapur": 10,
            }
        },
    )

    customer_name: str = Field(..., min_length=1, max_length=100)
    menu_summary: str = Field(..., min_length=1, max_length=255)
    zona: str = Field(..., min_length=1, max_length=50)
    jarak_km: float = Field(..., gt=0, le=100, description="Jarak pengiriman (km)")
    cuaca: int = Field(..., ge=0, le=1, description="0 = Cerah, 1 = Hujan")
    jam_sibuk: int = Field(..., ge=0, le=1, description="0 = Normal, 1 = Jam Sibuk")
    antrean_dapur: int = Field(..., ge=0, le=500, description="Jumlah pesanan aktif di dapur")


class OrderUpdate(BaseModel):
    """Input pembaruan pesanan oleh Admin (semua field opsional).

    Jika salah satu fitur AI (jarak_km, antrean_dapur, cuaca, jam_sibuk) diubah,
    predicted_eta dan risk_label dihitung ulang otomatis memakai model AI.
    """

    model_config = ConfigDict(str_strip_whitespace=True)

    customer_name: str | None = Field(None, min_length=1, max_length=100)
    menu_summary: str | None = Field(None, min_length=1, max_length=255)
    zona: str | None = Field(None, min_length=1, max_length=50)
    jarak_km: float | None = Field(None, gt=0, le=100)
    cuaca: int | None = Field(None, ge=0, le=1)
    jam_sibuk: int | None = Field(None, ge=0, le=1)
    antrean_dapur: int | None = Field(None, ge=0, le=500)
    status: OrderStatus | None = Field(None, description="Status pengiriman pesanan")
    batch_id: int | None = Field(
        None, ge=1, description="ID batch; kirim null untuk melepas pesanan dari batch"
    )


class OrderRead(BaseModel):
    """Representasi pesanan lengkap beserta info batch dan kurir (jika sudah ditugaskan)."""

    id: int
    customer_name: str
    menu_summary: str
    zona: str
    jarak_km: float
    cuaca: int
    jam_sibuk: int
    antrean_dapur: int
    predicted_eta: int
    risk_label: RiskLabel
    status: OrderStatus
    batch_id: int | None = None
    batch_zona: str | None = None
    batch_status: BatchStatus | None = None
    courier_id: int | None = None
    courier_name: str | None = None
    created_at: datetime


class OrderDeleteResponse(BaseModel):
    message: str
    id: int


class PelangganOrderCreate(BaseModel):
    """Input pembuatan pesanan oleh Pelanggan (nama pelanggan diambil dari akun login)."""

    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "menu_summary": "Pizza Pepperoni Large + 2x Cola",
                "zona": "Utara",
                "jarak_km": 3.4,
                "cuaca": 0,
            }
        },
    )

    menu_summary: str = Field(..., min_length=1, max_length=255)
    zona: str = Field(..., min_length=1, max_length=50)
    jarak_km: float = Field(..., gt=0, le=100, description="Jarak pengiriman (km)")
    cuaca: int = Field(..., ge=0, le=1, description="0 = Cerah, 1 = Hujan")
    jam_sibuk: int | None = Field(
        None,
        ge=0,
        le=1,
        description="Opsional. Jika tidak diisi, dideteksi otomatis dari jam pemesanan (WIB).",
    )
    antrean_dapur: int | None = Field(
        None,
        ge=0,
        le=500,
        description="Opsional. Jika tidak diisi, dihitung otomatis dari pesanan aktif di dapur.",
    )


class TrackingStep(BaseModel):
    """Satu tahap progres pengiriman untuk halaman tracking."""

    status: OrderStatus
    label: str
    completed: bool


class OrderTrackingResponse(OrderRead):
    """Status pesanan lengkap dengan progres tahapan pengiriman."""

    current_step: int = Field(..., description="Indeks tahap saat ini (0=Menunggu .. 3=Tiba)")
    progress: list[TrackingStep]
    is_completed: bool
