"""Endpoint khusus Kurir: daftar tugas, detail batch, dan update status pengantaran."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_kurir
from app.database import get_db
from app.models import (
    BatchStatus,
    Courier,
    CourierStatus,
    DeliveryBatch,
    Order,
    OrderStatus,
    User,
)
from app.schemas.delivery import (
    BatchRead,
    CourierDeliveriesResponse,
    CourierOrderStatusResponse,
    CourierStatusUpdateRequest,
)
from app.services.orders import (
    BATCH_LOAD_OPTIONS,
    fetch_batch,
    fetch_order,
    sync_batch_and_courier,
)
from app.services.serializers import batch_to_read, courier_to_read, order_to_read

router = APIRouter(
    prefix="/api/kurir",
    tags=["Kurir"],
    dependencies=[Depends(require_kurir)],
)

# Urutan transisi status yang diizinkan (harus berurutan).
ALLOWED_TRANSITIONS: dict[OrderStatus, OrderStatus | None] = {
    OrderStatus.MENUNGGU: OrderStatus.DIPROSES,
    OrderStatus.DIPROSES: OrderStatus.DIANTAR,
    OrderStatus.DIANTAR: OrderStatus.TIBA,
    OrderStatus.TIBA: None,
}


def _get_courier_for_user(db: Session, user: User) -> Courier:
    """Ambil data kurir yang tertaut ke akun login kurir."""
    courier = db.scalar(select(Courier).where(Courier.user_id == user.id))
    if courier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data kurir untuk akun ini tidak ditemukan.",
        )
    return courier


def _load_active_batches(db: Session, courier_id: int) -> list[DeliveryBatch]:
    """Ambil batch Aktif milik kurir, diurutkan sesuai urutan zona lalu waktu dibuat."""
    stmt = (
        select(DeliveryBatch)
        .options(*BATCH_LOAD_OPTIONS)
        .where(
            DeliveryBatch.courier_id == courier_id,
            DeliveryBatch.status_batch == BatchStatus.AKTIF,
        )
        .order_by(DeliveryBatch.zona.asc(), DeliveryBatch.waktu_dibuat.asc(), DeliveryBatch.id.asc())
    )
    return list(db.scalars(stmt).all())


@router.get(
    "/deliveries",
    response_model=CourierDeliveriesResponse,
    summary="Daftar tugas pengantaran aktif milik kurir yang login",
)
def list_my_deliveries(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CourierDeliveriesResponse:
    """Tampilkan data kurir, daftar batch aktif (sesuai urutan zona), dan pesanannya."""
    courier = _get_courier_for_user(db, current_user)
    batches = _load_active_batches(db, courier.id)
    batch_reads = [batch_to_read(batch) for batch in batches]
    return CourierDeliveriesResponse(
        courier=courier_to_read(db, courier),
        batches=batch_reads,
        total_active_orders=sum(batch.jumlah_belum_tiba for batch in batch_reads),
    )


@router.get(
    "/batches/{batch_id}",
    response_model=BatchRead,
    summary="Detail satu batch tugas milik kurir",
)
def get_my_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BatchRead:
    """Ambil detail batch yang ditugaskan ke kurir yang sedang login."""
    courier = _get_courier_for_user(db, current_user)
    batch = fetch_batch(db, batch_id)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Batch #{batch_id} tidak ditemukan.",
        )
    if batch.courier_id != courier.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Batch ini bukan bagian dari tugas pengantaran Anda.",
        )
    return batch_to_read(batch)


@router.patch(
    "/orders/{order_id}/status",
    response_model=CourierOrderStatusResponse,
    summary="Perbarui status pesanan (Menunggu -> Diproses -> Diantar -> Tiba)",
)
@router.put(
    "/orders/{order_id}/status",
    response_model=CourierOrderStatusResponse,
    summary="Perbarui status pesanan (Menunggu -> Diproses -> Diantar -> Tiba)",
)
def update_order_status(
    order_id: int,
    payload: CourierStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CourierOrderStatusResponse:
    """Perbarui status pengantaran secara berurutan untuk pesanan pada batch kurir.

    - Transisi wajib berurutan: Menunggu -> Diproses -> Diantar -> Tiba.
    - Transisi yang melompat/mundur ditolak dengan HTTP 409.
    - Kurir hanya dapat memperbarui pesanan milik batch-nya sendiri (403).
    - Saat pesanan menjadi ``Tiba``, ``total_antaran`` kurir bertambah 1.
    - Jika seluruh pesanan dalam batch sudah ``Tiba``, batch menjadi ``Selesai`` dan
      kurir otomatis kembali ``Tersedia`` (bila tidak ada batch Aktif lain).
    """
    courier = _get_courier_for_user(db, current_user)
    order = fetch_order(db, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pesanan #{order_id} tidak ditemukan.",
        )

    if order.batch is None or order.batch.courier_id != courier.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pesanan ini bukan bagian dari tugas pengantaran Anda.",
        )

    batch_id = order.batch_id
    assert batch_id is not None  # pesanan pada batch selalu memiliki batch_id

    current_status = order.status
    expected_next = ALLOWED_TRANSITIONS[current_status]
    if expected_next is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Pesanan #{order.id} sudah berstatus Tiba dan tidak dapat diubah lagi.",
        )
    if payload.status != expected_next:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Transisi status tidak valid: {current_status.value} -> "
                f"{payload.status.value}. Status berikutnya yang diizinkan: "
                f"{expected_next.value}."
            ),
        )

    order.status = payload.status
    if payload.status == OrderStatus.TIBA:
        courier.total_antaran += 1
    db.flush()

    sync_batch_and_courier(db, batch_id)
    db.commit()

    refreshed_order = fetch_order(db, order_id)
    refreshed_batch = fetch_batch(db, batch_id)
    refreshed_courier = db.get(Courier, courier.id)
    assert refreshed_order is not None and refreshed_batch is not None and refreshed_courier is not None
    db.refresh(refreshed_courier)

    batch_completed = refreshed_batch.status_batch == BatchStatus.SELESAI
    courier_released = refreshed_courier.status == CourierStatus.TERSEDIA
    next_status = ALLOWED_TRANSITIONS[refreshed_order.status]

    base = order_to_read(
        refreshed_order, batch=refreshed_batch, courier=refreshed_courier
    )
    message = f"Status pesanan #{order_id} diperbarui menjadi {refreshed_order.status.value}."
    if batch_completed and courier_released:
        message += (
            " Semua pesanan dalam batch telah Tiba; batch Selesai dan kurir "
            "otomatis kembali berstatus Tersedia."
        )
    elif batch_completed:
        message += (
            " Semua pesanan dalam batch telah Tiba; batch Selesai, namun kurir "
            "masih memiliki batch aktif lain."
        )

    return CourierOrderStatusResponse(
        **base.model_dump(),
        courier_status=refreshed_courier.status,
        batch_completed=batch_completed,
        courier_released=courier_released,
        next_status=next_status,
        message=message,
    )
