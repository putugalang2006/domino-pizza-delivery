"""Helper serialisasi ORM ke skema Pydantic agar respons API konsisten."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    BatchStatus,
    Courier,
    DeliveryBatch,
    Order,
    OrderStatus,
    User,
)
from app.schemas.auth import UserRead
from app.schemas.couriers import CourierRead
from app.schemas.delivery import BatchRead
from app.schemas.orders import OrderRead, OrderTrackingResponse, TrackingStep

TRACKING_STEPS: tuple[tuple[OrderStatus, str], ...] = (
    (OrderStatus.MENUNGGU, "Pesanan diterima dan masuk antrean dapur"),
    (OrderStatus.DIPROSES, "Pesanan sedang diproses di dapur"),
    (OrderStatus.DIANTAR, "Pesanan sedang diantar oleh kurir"),
    (OrderStatus.TIBA, "Pesanan telah tiba di alamat pelanggan"),
)

TRACKING_STATUS_ORDER: tuple[OrderStatus, ...] = tuple(
    status for status, _ in TRACKING_STEPS
)


def user_to_read(user: User, courier_id: int | None = None) -> UserRead:
    """Representasikan user yang sedang login (termasuk courier_id bila tertaut)."""
    if courier_id is None and user.courier is not None:
        courier_id = user.courier.id
    return UserRead(
        id=user.id,
        username=user.username,
        role=user.role,
        nama_lengkap=user.nama_lengkap,
        courier_id=courier_id,
    )


def order_to_read(
    order: Order,
    batch: DeliveryBatch | None = None,
    courier: Courier | None = None,
) -> OrderRead:
    """Representasikan satu pesanan lengkap beserta info batch dan kurirnya."""
    if batch is None and order.batch_id is not None:
        batch = order.batch
    if courier is None and batch is not None:
        courier = batch.courier

    return OrderRead(
        id=order.id,
        customer_name=order.customer_name,
        menu_summary=order.menu_summary,
        zona=order.zona,
        jarak_km=float(order.jarak_km),
        cuaca=order.cuaca,
        jam_sibuk=order.jam_sibuk,
        antrean_dapur=order.antrean_dapur,
        predicted_eta=order.predicted_eta,
        risk_label=order.risk_label,
        status=order.status,
        batch_id=order.batch_id,
        batch_zona=batch.zona if batch is not None else None,
        batch_status=batch.status_batch if batch is not None else None,
        courier_id=courier.id if courier is not None else None,
        courier_name=courier.nama_kurir if courier is not None else None,
        created_at=order.created_at,
    )


def order_to_tracking(order: Order) -> OrderTrackingResponse:
    """Representasikan tracking pesanan: data pesanan + progres tahap pengiriman."""
    base = order_to_read(order)
    current_step = TRACKING_STATUS_ORDER.index(order.status)
    progress = [
        TrackingStep(
            status=step_status,
            label=label,
            completed=position <= current_step,
        )
        for position, (step_status, label) in enumerate(TRACKING_STEPS)
    ]
    return OrderTrackingResponse(
        **base.model_dump(),
        current_step=current_step,
        progress=progress,
        is_completed=order.status == OrderStatus.TIBA,
    )


def batch_to_read(batch: DeliveryBatch) -> BatchRead:
    """Representasikan batch pengantaran beserta seluruh pesanannya."""
    courier = batch.courier
    orders = sorted(batch.orders, key=lambda item: item.id)
    order_reads = [order_to_read(order, batch=batch, courier=courier) for order in orders]
    return BatchRead(
        id=batch.id,
        courier_id=batch.courier_id,
        courier_name=courier.nama_kurir,
        zona=batch.zona,
        status_batch=batch.status_batch,
        waktu_dibuat=batch.waktu_dibuat,
        orders=order_reads,
        jumlah_pesanan=len(order_reads),
        jumlah_belum_tiba=sum(1 for order in order_reads if order.status != OrderStatus.TIBA),
    )


def courier_to_read(db: Session, courier: Courier) -> CourierRead:
    """Representasikan kurir beserta jumlah batch dan pesanan aktifnya."""
    active_batches = int(
        db.scalar(
            select(func.count())
            .select_from(DeliveryBatch)
            .where(
                DeliveryBatch.courier_id == courier.id,
                DeliveryBatch.status_batch == BatchStatus.AKTIF,
            )
        )
        or 0
    )
    active_orders = int(
        db.scalar(
            select(func.count())
            .select_from(Order)
            .join(DeliveryBatch, Order.batch_id == DeliveryBatch.id)
            .where(
                DeliveryBatch.courier_id == courier.id,
                DeliveryBatch.status_batch == BatchStatus.AKTIF,
                Order.status != OrderStatus.TIBA,
            )
        )
        or 0
    )
    username = courier.user.username if courier.user is not None else None
    return CourierRead(
        id=courier.id,
        user_id=courier.user_id,
        username=username,
        nama_kurir=courier.nama_kurir,
        status=courier.status,
        total_antaran=courier.total_antaran,
        active_batches=active_batches,
        active_orders=active_orders,
        created_at=courier.created_at,
    )
