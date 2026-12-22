"""Skema Pydantic untuk batch pengantaran, Auto-Assign, dan pembaruan status kurir."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.models import BatchStatus, CourierStatus, OrderStatus
from app.schemas.couriers import CourierRead
from app.schemas.orders import OrderRead


class BatchRead(BaseModel):
    """Batch pengantaran beserta daftar pesanannya."""

    id: int
    courier_id: int
    courier_name: str
    zona: str
    status_batch: BatchStatus
    waktu_dibuat: datetime
    orders: list[OrderRead] = Field(default_factory=list)
    jumlah_pesanan: int = 0
    jumlah_belum_tiba: int = 0


class AutoAssignBatchInfo(BaseModel):
    """Ringkasan satu batch yang dibuat oleh Auto-Assign."""

    id: int
    courier_id: int
    courier_name: str
    zona: str
    status_batch: BatchStatus
    order_ids: list[int]
    jumlah_pesanan: int


class AutoAssignResponse(BaseModel):
    """Hasil eksekusi Auto-Assign."""

    message: str
    batches_created: int
    orders_assigned: int
    batches: list[AutoAssignBatchInfo]
    remaining_waiting_orders: int = Field(
        ..., description="Jumlah pesanan Menunggu tanpa batch yang belum tertugaskan"
    )


class CourierStatusUpdateRequest(BaseModel):
    """Status tujuan yang dikirim kurir saat memperbarui pengantaran."""

    status: OrderStatus = Field(
        ...,
        description="Status tujuan sesuai urutan: Menunggu -> Diproses -> Diantar -> Tiba",
    )


class CourierOrderStatusResponse(OrderRead):
    """Respons pembaruan status oleh kurir, termasuk status batch dan kurir terkini."""

    courier_status: CourierStatus
    batch_completed: bool = Field(..., description="True jika semua pesanan dalam batch sudah Tiba")
    courier_released: bool = Field(
        ..., description="True jika kurir otomatis kembali berstatus Tersedia"
    )
    next_status: OrderStatus | None = Field(
        None, description="Status berikutnya yang diizinkan, atau null jika sudah Tiba"
    )
    message: str


class CourierDeliveriesResponse(BaseModel):
    """Dashboard tugas aktif kurir yang sedang login."""

    courier: CourierRead
    batches: list[BatchRead]
    total_active_orders: int = Field(..., description="Jumlah pesanan belum Tiba pada batch aktif")
