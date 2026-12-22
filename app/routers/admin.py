"""Endpoint khusus Admin: CRUD pesanan, CRUD kurir, Auto-Assign, dan daftar batch."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.ml import predict_eta
from app.models import (
    BatchStatus,
    Courier,
    CourierStatus,
    DeliveryBatch,
    Order,
    OrderStatus,
    User,
    UserRole,
)
from app.schemas.couriers import (
    CourierCreate,
    CourierDeleteResponse,
    CourierRead,
    CourierUpdate,
)
from app.schemas.delivery import AutoAssignResponse, BatchRead
from app.schemas.orders import (
    OrderCreate,
    OrderDeleteResponse,
    OrderRead,
    OrderUpdate,
)
from app.security import hash_password
from app.services.auto_assign import run_auto_assign
from app.services.orders import (
    BATCH_LOAD_OPTIONS,
    FEATURE_FIELDS,
    ORDER_LOAD_OPTIONS,
    apply_ai_eta,
    fetch_batch,
    fetch_order,
    sync_batch_and_courier,
)
from app.services.serializers import batch_to_read, courier_to_read, order_to_read

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
    dependencies=[Depends(require_admin)],
)

NON_NULLABLE_ORDER_FIELDS = (
    "customer_name",
    "menu_summary",
    "zona",
    "jarak_km",
    "cuaca",
    "jam_sibuk",
    "antrean_dapur",
    "status",
)
NON_NULLABLE_COURIER_FIELDS = ("nama_kurir", "status", "total_antaran")


def _get_order_or_404(db: Session, order_id: int) -> Order:
    order = fetch_order(db, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pesanan #{order_id} tidak ditemukan.",
        )
    return order


def _get_courier_or_404(db: Session, courier_id: int) -> Courier:
    courier = db.get(Courier, courier_id)
    if courier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Kurir #{courier_id} tidak ditemukan.",
        )
    return courier


# ---------------------------------------------------------------------------
# CRUD Pesanan
# ---------------------------------------------------------------------------


@router.get(
    "/orders",
    response_model=list[OrderRead],
    summary="Daftar seluruh pesanan (dengan filter opsional)",
)
def list_orders(
    status_filter: OrderStatus | None = Query(
        None, alias="status", description="Filter berdasarkan status pesanan"
    ),
    zona: str | None = Query(None, description="Filter berdasarkan zona pengiriman"),
    batch_id: int | None = Query(None, ge=1, description="Filter berdasarkan ID batch"),
    db: Session = Depends(get_db),
) -> list[OrderRead]:
    """Ambil semua pesanan, diurutkan dari yang terbaru."""
    stmt = select(Order).options(*ORDER_LOAD_OPTIONS)
    if status_filter is not None:
        stmt = stmt.where(Order.status == status_filter)
    if zona is not None:
        stmt = stmt.where(Order.zona == zona.strip())
    if batch_id is not None:
        stmt = stmt.where(Order.batch_id == batch_id)
    stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())

    orders = db.scalars(stmt).all()
    return [order_to_read(order) for order in orders]


@router.post(
    "/orders",
    response_model=OrderRead,
    status_code=status.HTTP_201_CREATED,
    summary="Buat pesanan baru (ETA dihitung otomatis oleh AI)",
)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)) -> OrderRead:
    """Buat pesanan berstatus Menunggu dan hitung ETA + label risiko dengan model AI."""
    prediction = predict_eta(
        jarak_km=payload.jarak_km,
        antrean_dapur=payload.antrean_dapur,
        cuaca=payload.cuaca,
        jam_sibuk=payload.jam_sibuk,
        db=db,
    )
    order = Order(
        customer_name=payload.customer_name,
        menu_summary=payload.menu_summary,
        zona=payload.zona,
        jarak_km=payload.jarak_km,
        cuaca=payload.cuaca,
        jam_sibuk=payload.jam_sibuk,
        antrean_dapur=payload.antrean_dapur,
        predicted_eta=prediction.predicted_eta,
        risk_label=prediction.risk_label,
        status=OrderStatus.MENUNGGU,
        batch_id=None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(order)
    db.commit()

    created = _get_order_or_404(db, order.id)
    return order_to_read(created)


@router.get(
    "/orders/{order_id}",
    response_model=OrderRead,
    summary="Detail satu pesanan",
)
def get_order(order_id: int, db: Session = Depends(get_db)) -> OrderRead:
    """Ambil detail pesanan berdasarkan ID."""
    return order_to_read(_get_order_or_404(db, order_id))


@router.patch(
    "/orders/{order_id}",
    response_model=OrderRead,
    summary="Perbarui pesanan (partial update)",
)
@router.put(
    "/orders/{order_id}",
    response_model=OrderRead,
    summary="Perbarui pesanan",
)
def update_order(
    order_id: int,
    payload: OrderUpdate,
    db: Session = Depends(get_db),
) -> OrderRead:
    """Perbarui data/status/batch pesanan.

    - Jika fitur AI (jarak_km, antrean_dapur, cuaca, jam_sibuk) berubah, ETA dan
      label risiko dihitung ulang otomatis.
    - Pesanan non-Menunggu wajib memiliki batch.
    - Zona pesanan harus sesuai dengan zona batch tujuannya.
    - Status batch dan status kurir disinkronkan setelah perubahan.
    """
    order = _get_order_or_404(db, order_id)
    fields = payload.model_fields_set

    for field_name in NON_NULLABLE_ORDER_FIELDS:
        if field_name in fields and getattr(payload, field_name) is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Field '{field_name}' tidak boleh bernilai null.",
            )

    old_batch_id = order.batch_id

    if "customer_name" in fields:
        order.customer_name = payload.customer_name  # type: ignore[assignment]
    if "menu_summary" in fields:
        order.menu_summary = payload.menu_summary  # type: ignore[assignment]
    if "zona" in fields:
        order.zona = payload.zona  # type: ignore[assignment]
    if "jarak_km" in fields:
        order.jarak_km = payload.jarak_km  # type: ignore[assignment]
    if "cuaca" in fields:
        order.cuaca = payload.cuaca  # type: ignore[assignment]
    if "jam_sibuk" in fields:
        order.jam_sibuk = payload.jam_sibuk  # type: ignore[assignment]
    if "antrean_dapur" in fields:
        order.antrean_dapur = payload.antrean_dapur  # type: ignore[assignment]
    if "status" in fields:
        order.status = payload.status  # type: ignore[assignment]

    # Validasi status & batch.
    new_status = order.status
    new_batch_id = order.batch_id
    if "batch_id" in fields:
        new_batch_id = payload.batch_id
        order.batch = None  # lepaskan dulu; ditautkan ulang di bawah bila valid

    if new_status != OrderStatus.MENUNGGU and new_batch_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Pesanan berstatus '{new_status.value}' wajib memiliki batch_id. "
                "Tentukan batch_id terlebih dahulu."
            ),
        )

    if new_batch_id is not None:
        batch = (
            order.batch
            if old_batch_id == new_batch_id and order.batch is not None
            else db.get(DeliveryBatch, new_batch_id)
        )
        if batch is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Batch #{new_batch_id} tidak ditemukan.",
            )
        if batch.id != old_batch_id and batch.status_batch == BatchStatus.SELESAI:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Batch #{batch.id} sudah berstatus Selesai dan tidak dapat "
                    "ditambahkan pesanan baru."
                ),
            )
        if batch.zona != order.zona:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Zona pesanan '{order.zona}' tidak sama dengan zona batch "
                    f"#{batch.id} ('{batch.zona}')."
                ),
            )
        order.batch = batch
        new_batch_id = batch.id
    else:
        order.batch = None

    # Hitung ulang ETA hanya bila fitur AI berubah.
    if any(field_name in fields for field_name in FEATURE_FIELDS):
        apply_ai_eta(db, order)

    db.flush()

    # Sinkronkan batch lama dan batch baru (jika berbeda).
    if old_batch_id is not None:
        sync_batch_and_courier(db, old_batch_id)
    if new_batch_id is not None and new_batch_id != old_batch_id:
        sync_batch_and_courier(db, new_batch_id)

    db.commit()
    refreshed = _get_order_or_404(db, order_id)
    return order_to_read(refreshed)


@router.delete(
    "/orders/{order_id}",
    response_model=OrderDeleteResponse,
    summary="Hapus pesanan",
)
def delete_order(order_id: int, db: Session = Depends(get_db)) -> OrderDeleteResponse:
    """Hapus pesanan. Batch terkait disinkronkan ulang (bisa menjadi Selesai)."""
    order = _get_order_or_404(db, order_id)
    batch_id = order.batch_id

    db.delete(order)
    db.flush()
    if batch_id is not None:
        sync_batch_and_courier(db, batch_id)
    db.commit()

    return OrderDeleteResponse(
        message=f"Pesanan #{order_id} berhasil dihapus.",
        id=order_id,
    )


# ---------------------------------------------------------------------------
# CRUD Kurir
# ---------------------------------------------------------------------------


@router.get(
    "/couriers",
    response_model=list[CourierRead],
    summary="Daftar seluruh kurir",
)
def list_couriers(
    status_filter: CourierStatus | None = Query(
        None, alias="status", description="Filter berdasarkan status kurir"
    ),
    db: Session = Depends(get_db),
) -> list[CourierRead]:
    """Ambil semua kurir beserta beban batch/pesanan aktifnya."""
    stmt = select(Courier)
    if status_filter is not None:
        stmt = stmt.where(Courier.status == status_filter)
    stmt = stmt.order_by(Courier.id.asc())
    couriers = db.scalars(stmt).all()
    return [courier_to_read(db, courier) for courier in couriers]


@router.get(
    "/couriers/{courier_id}",
    response_model=CourierRead,
    summary="Detail satu kurir",
)
def get_courier(courier_id: int, db: Session = Depends(get_db)) -> CourierRead:
    """Ambil detail kurir berdasarkan ID."""
    return courier_to_read(db, _get_courier_or_404(db, courier_id))


@router.post(
    "/couriers",
    response_model=CourierRead,
    status_code=status.HTTP_201_CREATED,
    summary="Tambah data kurir (opsional sekaligus buat akun login kurir)",
)
def create_courier(
    payload: CourierCreate,
    db: Session = Depends(get_db),
) -> CourierRead:
    """Buat data kurir baru.

    Bila ``username`` dan ``password`` diisi, sistem juga membuat akun user dengan
    role ``kurir`` yang langsung tertaut ke data kurir ini.
    """
    linked_user: User | None = None
    if payload.username is not None and payload.password is not None:
        existing = db.scalar(select(User).where(User.username == payload.username))
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '{payload.username}' sudah digunakan.",
            )
        linked_user = User(
            username=payload.username,
            password_hash=hash_password(payload.password),
            role=UserRole.KURIR,
            nama_lengkap=payload.nama_kurir,
        )
        db.add(linked_user)
        db.flush()

    courier = Courier(
        user_id=linked_user.id if linked_user is not None else None,
        nama_kurir=payload.nama_kurir,
        status=payload.status,
        total_antaran=payload.total_antaran,
    )
    db.add(courier)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Gagal menyimpan kurir: username atau data duplikat.",
        ) from exc

    db.refresh(courier)
    return courier_to_read(db, courier)


@router.patch(
    "/couriers/{courier_id}",
    response_model=CourierRead,
    summary="Perbarui data kurir (partial update)",
)
@router.put(
    "/couriers/{courier_id}",
    response_model=CourierRead,
    summary="Perbarui data kurir",
)
def update_courier(
    courier_id: int,
    payload: CourierUpdate,
    db: Session = Depends(get_db),
) -> CourierRead:
    """Perbarui nama, status, atau total antaran kurir.

    Kurir tidak dapat dipaksa berstatus ``Tersedia`` jika masih memiliki pesanan
    aktif yang belum Tiba (HTTP 409).
    """
    courier = _get_courier_or_404(db, courier_id)
    fields = payload.model_fields_set

    for field_name in NON_NULLABLE_COURIER_FIELDS:
        if field_name in fields and getattr(payload, field_name) is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Field '{field_name}' tidak boleh bernilai null.",
            )

    if "status" in fields and payload.status == CourierStatus.TERSEDIA:
        info = courier_to_read(db, courier)
        if info.active_orders > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Kurir '{courier.nama_kurir}' masih memiliki {info.active_orders} "
                    "pesanan aktif pada batch berjalan sehingga belum dapat berstatus Tersedia."
                ),
            )

    if "nama_kurir" in fields:
        courier.nama_kurir = payload.nama_kurir  # type: ignore[assignment]
        if courier.user is not None:
            courier.user.nama_lengkap = payload.nama_kurir  # type: ignore[assignment]
    if "status" in fields:
        courier.status = payload.status  # type: ignore[assignment]
    if "total_antaran" in fields:
        courier.total_antaran = payload.total_antaran  # type: ignore[assignment]

    db.commit()
    db.refresh(courier)
    return courier_to_read(db, courier)


@router.delete(
    "/couriers/{courier_id}",
    response_model=CourierDeleteResponse,
    summary="Hapus data kurir",
)
def delete_courier(
    courier_id: int,
    db: Session = Depends(get_db),
) -> CourierDeleteResponse:
    """Hapus kurir yang belum memiliki riwayat batch.

    Kurir yang memiliki batch (Aktif/Selesai) tidak dapat dihapus (HTTP 409) karena
    data batch merujuk ke kurir (FK RESTRICT). Jika kurir memiliki akun login, akun
    tersebut ikut dihapus.
    """
    courier = _get_courier_or_404(db, courier_id)
    batch_count = int(
        db.scalar(
            select(func.count())
            .select_from(DeliveryBatch)
            .where(DeliveryBatch.courier_id == courier.id)
        )
        or 0
    )
    if batch_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Kurir '{courier.nama_kurir}' tidak dapat dihapus karena masih memiliki "
                f"{batch_count} riwayat batch pengantaran."
            ),
        )

    courier_name = courier.nama_kurir
    linked_user = courier.user
    db.delete(courier)
    db.flush()
    if linked_user is not None:
        db.delete(linked_user)
    db.commit()

    return CourierDeleteResponse(
        message=f"Kurir '{courier_name}' berhasil dihapus.",
        id=courier_id,
    )


# ---------------------------------------------------------------------------
# Auto-Assign & Batch
# ---------------------------------------------------------------------------


@router.post(
    "/auto-assign",
    response_model=AutoAssignResponse,
    summary="Auto-Assign pesanan Menunggu ke kurir Tersedia (maks. 3 pesanan se-zona)",
)
def auto_assign(db: Session = Depends(get_db)) -> AutoAssignResponse:
    """Kelompokkan pesanan Menunggu per zona (maks. 3) dan tugaskan ke kurir Tersedia.

    Setiap batch yang dibuat dicatat di ``delivery_batches`` dan kurir berubah
    menjadi ``Mengantar``. Aman dipanggil berulang: pesanan yang sudah memiliki
    batch tidak akan ditugaskan dua kali.
    """
    return run_auto_assign(db)


@router.get(
    "/batches",
    response_model=list[BatchRead],
    summary="Daftar batch pengantaran",
)
def list_batches(
    status_filter: BatchStatus | None = Query(
        None, alias="status_batch", description="Filter status batch"
    ),
    courier_id: int | None = Query(None, ge=1, description="Filter berdasarkan ID kurir"),
    db: Session = Depends(get_db),
) -> list[BatchRead]:
    """Ambil semua batch pengantaran beserta daftar pesanannya."""
    stmt = select(DeliveryBatch).options(*BATCH_LOAD_OPTIONS)
    if status_filter is not None:
        stmt = stmt.where(DeliveryBatch.status_batch == status_filter)
    if courier_id is not None:
        stmt = stmt.where(DeliveryBatch.courier_id == courier_id)
    stmt = stmt.order_by(DeliveryBatch.waktu_dibuat.desc(), DeliveryBatch.id.desc())

    batches = db.scalars(stmt).all()
    return [batch_to_read(batch) for batch in batches]


@router.get(
    "/batches/{batch_id}",
    response_model=BatchRead,
    summary="Detail satu batch pengantaran",
)
def get_batch(batch_id: int, db: Session = Depends(get_db)) -> BatchRead:
    """Ambil detail batch berdasarkan ID."""
    batch = fetch_batch(db, batch_id)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Batch #{batch_id} tidak ditemukan.",
        )
    return batch_to_read(batch)
