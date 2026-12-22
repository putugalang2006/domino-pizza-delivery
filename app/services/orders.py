"""Service helper untuk pesanan: eager loading, sinkronisasi batch/kurir, dan prediksi ETA."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.ml import predict_eta
from app.models import (
    BatchStatus,
    Courier,
    CourierStatus,
    DeliveryBatch,
    Order,
    OrderStatus,
)

ORDER_LOAD_OPTIONS = (
    selectinload(Order.batch).selectinload(DeliveryBatch.courier),
)
BATCH_LOAD_OPTIONS = (
    selectinload(DeliveryBatch.courier),
    selectinload(DeliveryBatch.orders),
)

FEATURE_FIELDS: tuple[str, ...] = ("jarak_km", "antrean_dapur", "cuaca", "jam_sibuk")


def fetch_order(db: Session, order_id: int) -> Order | None:
    """Ambil pesanan dengan relasi batch & kurir yang sudah di-eager-load."""
    stmt = (
        select(Order)
        .options(*ORDER_LOAD_OPTIONS)
        .where(Order.id == order_id)
        .execution_options(populate_existing=True)
    )
    return db.scalar(stmt)


def fetch_batch(db: Session, batch_id: int) -> DeliveryBatch | None:
    """Ambil batch dengan relasi kurir & pesanan yang sudah di-eager-load."""
    stmt = (
        select(DeliveryBatch)
        .options(*BATCH_LOAD_OPTIONS)
        .where(DeliveryBatch.id == batch_id)
        .execution_options(populate_existing=True)
    )
    return db.scalar(stmt)


def apply_ai_eta(db: Session, order: Order) -> None:
    """Hitung ulang predicted_eta & risk_label pesanan memakai model AI."""
    prediction = predict_eta(
        jarak_km=float(order.jarak_km),
        antrean_dapur=int(order.antrean_dapur),
        cuaca=int(order.cuaca),
        jam_sibuk=int(order.jam_sibuk),
        db=db,
    )
    order.predicted_eta = prediction.predicted_eta
    order.risk_label = prediction.risk_label


def sync_batch_and_courier(db: Session, batch_id: int) -> tuple[DeliveryBatch | None, bool]:
    """Sinkronkan status batch dan status kurir berdasarkan status pesanan terkini.

    Aturan:
    - Batch berstatus ``Selesai`` jika tidak memiliki pesanan atau seluruh pesanannya ``Tiba``;
      selain itu ``Aktif``.
    - Bila batch belum selesai, kurir berstatus ``Mengantar``.
    - Bila batch selesai, kurir kembali ``Tersedia`` HANYA jika tidak ada batch Aktif lain;
      jika masih ada batch Aktif lain, kurir tetap ``Mengantar``.

    Returns:
        Tuple (batch yang sudah disinkronkan atau None, apakah batch selesai).
    """
    # Flush agar perubahan status pesanan/batch lain terlihat oleh query di bawah.
    db.flush()

    batch = db.get(DeliveryBatch, batch_id)
    if batch is None:
        return None, False

    statuses = list(
        db.scalars(select(Order.status).where(Order.batch_id == batch_id)).all()
    )
    # Batch kosong dianggap selesai.
    all_done = all(status == OrderStatus.TIBA for status in statuses)
    batch.status_batch = BatchStatus.SELESAI if all_done else BatchStatus.AKTIF
    db.flush()

    courier = db.get(Courier, batch.courier_id)
    if courier is not None:
        if all_done:
            other_active = int(
                db.scalar(
                    select(func.count())
                    .select_from(DeliveryBatch)
                    .where(
                        DeliveryBatch.courier_id == courier.id,
                        DeliveryBatch.status_batch == BatchStatus.AKTIF,
                        DeliveryBatch.id != batch.id,
                    )
                )
                or 0
            )
            courier.status = (
                CourierStatus.TERSEDIA if other_active == 0 else CourierStatus.MENGANTAR
            )
        else:
            courier.status = CourierStatus.MENGANTAR
        db.flush()

    return batch, all_done


def count_active_kitchen_orders(db: Session) -> int:
    """Hitung jumlah pesanan aktif di dapur (status Menunggu atau Diproses)."""
    return int(
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(Order.status.in_((OrderStatus.MENUNGGU, OrderStatus.DIPROSES)))
        )
        or 0
    )


def detect_jam_sibuk(now: datetime | None = None) -> int:
    """Deteksi jam sibuk otomatis berdasarkan jam WIB (11:00-13:00 dan 17:00-20:00).

    Returns:
        1 jika jam sibuk, 0 jika normal.
    """
    try:
        jakarta = ZoneInfo("Asia/Jakarta")
    except ZoneInfoNotFoundError:  # pragma: no cover - fallback bila tzdata tidak tersedia
        jakarta = timezone(timedelta(hours=7))

    reference = now if now is not None else datetime.now(timezone.utc)
    if reference.tzinfo is None:
        reference = reference.replace(tzinfo=timezone.utc)
    hour = reference.astimezone(jakarta).hour
    return 1 if (11 <= hour < 13 or 17 <= hour < 20) else 0
