"""Logika Auto-Assign: kelompokkan pesanan Menunggu se-zona ke kurir Tersedia.

Aturan bisnis (FR-07):
- Hanya pesanan berstatus ``Menunggu`` yang belum memiliki batch (``batch_id IS NULL``).
- Pesanan dikelompokkan per zona dengan urutan FIFO (created_at, id), maksimal 3
  pesanan per batch.
- Setiap batch ditugaskan ke satu kurir berstatus ``Tersedia``; kurir diurutkan
  berdasarkan ``total_antaran`` terkecil lalu ``id`` terkecil (beban paling ringan).
- Batch yang dibuat berstatus ``Aktif`` dan kurir berubah menjadi ``Mengantar``.
- Status pesanan tetap ``Menunggu`` (sudah tertaut ke batch) agar kurir memulai
  transisi berurutan ``Menunggu -> Diproses -> Diantar -> Tiba``.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    BatchStatus,
    Courier,
    CourierStatus,
    DeliveryBatch,
    Order,
    OrderStatus,
)
from app.schemas.delivery import AutoAssignBatchInfo, AutoAssignResponse

MAX_ORDERS_PER_BATCH = 3


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def build_batch_candidates(waiting_orders: list[Order]) -> list[list[Order]]:
    """Kelompokkan pesanan Menunggu per zona menjadi potongan maksimal 3 (FIFO).

    Potongan kemudian diurutkan berdasarkan waktu pesanan tertua di dalamnya agar
    pesanan yang paling lama menunggu mendapat prioritas kurir.
    """
    grouped_by_zona: dict[str, list[Order]] = {}
    for order in waiting_orders:
        grouped_by_zona.setdefault(order.zona, []).append(order)

    candidates: list[list[Order]] = []
    for zona_orders in grouped_by_zona.values():
        for start in range(0, len(zona_orders), MAX_ORDERS_PER_BATCH):
            candidates.append(zona_orders[start : start + MAX_ORDERS_PER_BATCH])

    candidates.sort(key=lambda chunk: (_as_utc(chunk[0].created_at), chunk[0].id))
    return candidates


def run_auto_assign(db: Session) -> AutoAssignResponse:
    """Jalankan Auto-Assign sekali secara atomik dan kembalikan ringkasannya."""
    now = datetime.now(timezone.utc)

    # Kunci baris pesanan & kurir yang relevan agar aman dari eksekusi bersamaan.
    waiting_orders = list(
        db.scalars(
            select(Order)
            .where(Order.status == OrderStatus.MENUNGGU, Order.batch_id.is_(None))
            .order_by(Order.created_at.asc(), Order.id.asc())
            .with_for_update()
        ).all()
    )
    available_couriers = list(
        db.scalars(
            select(Courier)
            .where(Courier.status == CourierStatus.TERSEDIA)
            .order_by(Courier.total_antaran.asc(), Courier.id.asc())
            .with_for_update()
        ).all()
    )

    if not waiting_orders:
        return AutoAssignResponse(
            message="Tidak ada pesanan berstatus Menunggu yang belum memiliki batch.",
            batches_created=0,
            orders_assigned=0,
            batches=[],
            remaining_waiting_orders=0,
        )

    if not available_couriers:
        return AutoAssignResponse(
            message=(
                "Tidak ada kurir berstatus Tersedia. "
                f"{len(waiting_orders)} pesanan Menunggu tetap berada di antrean."
            ),
            batches_created=0,
            orders_assigned=0,
            batches=[],
            remaining_waiting_orders=len(waiting_orders),
        )

    candidates = build_batch_candidates(waiting_orders)

    created_infos: list[AutoAssignBatchInfo] = []
    orders_assigned = 0

    for chunk, courier in zip(candidates, available_couriers):
        batch = DeliveryBatch(
            courier_id=courier.id,
            zona=chunk[0].zona,
            status_batch=BatchStatus.AKTIF,
            waktu_dibuat=now,
        )
        db.add(batch)
        db.flush()

        for order in chunk:
            order.batch_id = batch.id
        courier.status = CourierStatus.MENGANTAR
        db.flush()

        created_infos.append(
            AutoAssignBatchInfo(
                id=batch.id,
                courier_id=courier.id,
                courier_name=courier.nama_kurir,
                zona=batch.zona,
                status_batch=batch.status_batch,
                order_ids=[order.id for order in chunk],
                jumlah_pesanan=len(chunk),
            )
        )
        orders_assigned += len(chunk)

    db.commit()

    remaining = int(
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(Order.status == OrderStatus.MENUNGGU, Order.batch_id.is_(None))
        )
        or 0
    )

    if created_infos:
        message = (
            f"Auto-assign selesai: {len(created_infos)} batch dibuat dan "
            f"{orders_assigned} pesanan ditugaskan ke kurir."
        )
        if remaining > 0:
            message += f" Masih ada {remaining} pesanan Menunggu yang belum mendapat kurir."
    else:
        message = "Tidak ada batch yang dibuat."

    return AutoAssignResponse(
        message=message,
        batches_created=len(created_infos),
        orders_assigned=orders_assigned,
        batches=created_infos,
        remaining_waiting_orders=remaining,
    )
