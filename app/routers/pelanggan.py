"""Endpoint khusus Pelanggan: pemesanan dengan ETA AI, daftar pesanan, dan tracking."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_pelanggan
from app.database import get_db
from app.ml import predict_eta
from app.models import Order, OrderStatus, User
from app.schemas.orders import (
    OrderRead,
    OrderTrackingResponse,
    PelangganOrderCreate,
)
from app.services.orders import (
    ORDER_LOAD_OPTIONS,
    count_active_kitchen_orders,
    detect_jam_sibuk,
    fetch_order,
)
from app.services.serializers import order_to_read, order_to_tracking

router = APIRouter(
    prefix="/api/pelanggan",
    tags=["Pelanggan"],
    dependencies=[Depends(require_pelanggan)],
)


@router.post(
    "/orders",
    response_model=OrderRead,
    status_code=status.HTTP_201_CREATED,
    summary="Buat pesanan baru (ETA dihitung otomatis oleh AI)",
)
def create_my_order(
    payload: PelangganOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OrderRead:
    """Buat pesanan baru atas nama pelanggan yang login.

    - ``customer_name`` otomatis diisi dari ``nama_lengkap`` akun pelanggan.
    - ``jam_sibuk`` opsional: jika tidak diisi, dideteksi otomatis dari jam WIB
      (11:00-13:00 dan 17:00-20:00 dianggap jam sibuk).
    - ``antrean_dapur`` opsional: jika tidak diisi, dihitung otomatis dari jumlah
      pesanan aktif (Menunggu/Diproses) di dapur saat ini.
    - ETA dan label risiko dihitung memakai model Random Forest.
    """
    jam_sibuk = payload.jam_sibuk if payload.jam_sibuk is not None else detect_jam_sibuk()
    antrean_dapur = (
        payload.antrean_dapur
        if payload.antrean_dapur is not None
        else count_active_kitchen_orders(db)
    )

    prediction = predict_eta(
        jarak_km=payload.jarak_km,
        antrean_dapur=antrean_dapur,
        cuaca=payload.cuaca,
        jam_sibuk=jam_sibuk,
        db=db,
    )

    order = Order(
        customer_name=current_user.nama_lengkap,
        menu_summary=payload.menu_summary,
        zona=payload.zona,
        jarak_km=payload.jarak_km,
        cuaca=payload.cuaca,
        jam_sibuk=jam_sibuk,
        antrean_dapur=antrean_dapur,
        predicted_eta=prediction.predicted_eta,
        risk_label=prediction.risk_label,
        status=OrderStatus.MENUNGGU,
        batch_id=None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(order)
    db.commit()

    created = fetch_order(db, order.id)
    assert created is not None
    return order_to_read(created)


@router.get(
    "/orders",
    response_model=list[OrderRead],
    summary="Daftar pesanan milik pelanggan yang login",
)
def list_my_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[OrderRead]:
    """Ambil semua pesanan atas nama pelanggan yang sedang login (terbaru dulu)."""
    stmt = (
        select(Order)
        .options(*ORDER_LOAD_OPTIONS)
        .where(Order.customer_name == current_user.nama_lengkap)
        .order_by(Order.created_at.desc(), Order.id.desc())
    )
    orders = db.scalars(stmt).all()
    return [order_to_read(order) for order in orders]


@router.get(
    "/orders/{order_id}/tracking",
    response_model=OrderTrackingResponse,
    summary="Lacak status & ETA pesanan",
)
@router.get(
    "/orders/{order_id}",
    response_model=OrderTrackingResponse,
    summary="Detail/tracking status pesanan",
)
def track_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OrderTrackingResponse:
    """Lacak pesanan berdasarkan ID: status terkini, ETA AI, risiko, kurir, dan progres.

    Mode simulasi: pelanggan terautentikasi dapat melacak pesanan berdasarkan ID
    (mis. dari tautan tracking), sedangkan daftar pesanan saya difilter berdasarkan
    nama pelanggan akun yang login.
    """
    order = fetch_order(db, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pesanan #{order_id} tidak ditemukan.",
        )
    return order_to_tracking(order)
