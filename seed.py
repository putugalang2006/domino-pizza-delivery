"""Seeder data dummy Domino's Smart Delivery ETA & Route Helper.

Mengisi database dengan:
- 3 akun demo  : admin, kurir, pelanggan (password di-hash bcrypt)
- 5 data kurir : 1 kurir tertaut ke akun demo "kurir", 4 lainnya dummy
- 4 batch      : 3 batch aktif + 1 batch selesai
- 200 baris riwayat pengiriman historis (fitur + waktu aktual)
- 12 pesanan aktif dengan variasi zona dan status

PERINGATAN: skrip ini menjalankan drop_all + create_all sehingga seluruh tabel
dihapus dan dibuat ulang. Jalankan hanya untuk lingkungan pengembangan/demo.

Pemakaian:
    python seed.py

DATABASE_URL dibaca dari file .env di root proyek (atau environment variable).
"""

from __future__ import annotations

import random
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import (
    BatchStatus,
    Courier,
    CourierStatus,
    DeliveryBatch,
    HistoricalDelivery,
    Order,
    OrderStatus,
    RiskLabel,
    User,
    UserRole,
)
from app.security import hash_password

RANDOM_SEED = 42
TOTAL_HISTORICAL = 200
ETA_THRESHOLD_MENIT = 35  # PRD: Aman jika ETA <= 35 menit, Risiko Telat jika > 35 menit

ZONES = ("Utara", "Selatan", "Timur", "Barat", "Pusat")

# Rentang jarak realistis per zona (km) dari cabang.
ZONE_DISTANCE_KM: dict[str, tuple[float, float]] = {
    "Pusat": (1.0, 4.5),
    "Utara": (1.8, 7.0),
    "Selatan": (2.0, 7.5),
    "Timur": (2.5, 8.5),
    "Barat": (3.0, 9.5),
}

# Akun demo. Kredensial ini hanya untuk demonstrasi/UAS, bukan data produksi.
DEMO_ACCOUNTS = (
    {
        "username": "admin",
        "password": "admin123",
        "role": UserRole.ADMIN,
        "nama_lengkap": "Admin Cabang",
    },
    {
        "username": "kurir",
        "password": "kurir123",
        "role": UserRole.KURIR,
        "nama_lengkap": "Budi Santoso",
    },
    {
        "username": "pelanggan",
        "password": "pelanggan123",
        "role": UserRole.PELANGGAN,
        "nama_lengkap": "Rina Wijaya",
    },
)

# 5 kurir. Hanya kurir pertama yang tertaut ke akun demo "kurir".
COURIER_DATA = (
    {"nama_kurir": "Budi Santoso", "status": CourierStatus.MENGANTAR, "total_antaran": 184, "username": "kurir"},
    {"nama_kurir": "Agus Pratama", "status": CourierStatus.MENGANTAR, "total_antaran": 127},
    {"nama_kurir": "Siti Rahmawati", "status": CourierStatus.TERSEDIA, "total_antaran": 96},
    {"nama_kurir": "Dedi Kurniawan", "status": CourierStatus.MENGANTAR, "total_antaran": 152},
    {"nama_kurir": "Joko Susilo", "status": CourierStatus.TERSEDIA, "total_antaran": 73},
)

# Rencana batch pengantaran. courier_index merujuk ke urutan COURIER_DATA (0-based).
BATCH_DATA = (
    {"key": "utara", "courier_index": 0, "zona": "Utara", "status_batch": BatchStatus.AKTIF, "minutes_ago": 36},
    {"key": "timur", "courier_index": 1, "zona": "Timur", "status_batch": BatchStatus.AKTIF, "minutes_ago": 41},
    {"key": "pusat", "courier_index": 3, "zona": "Pusat", "status_batch": BatchStatus.AKTIF, "minutes_ago": 27},
    {"key": "selatan", "courier_index": 4, "zona": "Selatan", "status_batch": BatchStatus.SELESAI, "minutes_ago": 65},
)

# 12 pesanan aktif:
# - 4 Menunggu (belum punya batch, siap di-Auto-Assign)
# - 3 Diproses, 3 Diantar, 2 Tiba (tersebar pada 4 batch di atas)
# - Variasi 5 zona: Utara, Selatan, Timur, Barat, Pusat
# - campuran cuaca (0/1), jam sibuk (0/1), antrean dapur, dan label risiko
ACTIVE_ORDER_DATA = (
    {
        "customer_name": "Rina Wijaya",
        "menu_summary": "Pizza Pepperoni Large + 2x Cola",
        "zona": "Utara",
        "jarak_km": 3.4,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 10,
        "status": OrderStatus.MENUNGGU,
        "batch": None,
        "minutes_ago": 8,
    },
    {
        "customer_name": "Andi Saputra",
        "menu_summary": "Pizza Margherita Medium + Garlic Bread",
        "zona": "Selatan",
        "jarak_km": 4.8,
        "cuaca": 1,
        "jam_sibuk": 1,
        "antrean_dapur": 14,
        "status": OrderStatus.MENUNGGU,
        "batch": None,
        "minutes_ago": 14,
    },
    {
        "customer_name": "Maya Lestari",
        "menu_summary": "Pizza Meat Lovers Large + Chicken Wings",
        "zona": "Barat",
        "jarak_km": 3.2,
        "cuaca": 0,
        "jam_sibuk": 0,
        "antrean_dapur": 4,
        "status": OrderStatus.MENUNGGU,
        "batch": None,
        "minutes_ago": 21,
    },
    {
        "customer_name": "Fajar Nugroho",
        "menu_summary": "Pizza Cheese Lovers Regular + Choco Lava",
        "zona": "Pusat",
        "jarak_km": 2.1,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 12,
        "status": OrderStatus.MENUNGGU,
        "batch": None,
        "minutes_ago": 4,
    },
    {
        "customer_name": "Dewi Anggraini",
        "menu_summary": "Pizza BBQ Chicken Large + 2x Teh Botol",
        "zona": "Utara",
        "jarak_km": 3.8,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 7,
        "status": OrderStatus.DIANTAR,
        "batch": "utara",
        "minutes_ago": 32,
    },
    {
        "customer_name": "Hendra Gunawan",
        "menu_summary": "Pizza Super Supreme Medium + Breadsticks",
        "zona": "Utara",
        "jarak_km": 4.2,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 7,
        "status": OrderStatus.DIPROSES,
        "batch": "utara",
        "minutes_ago": 30,
    },
    {
        "customer_name": "Sari Wulandari",
        "menu_summary": "Pizza Tuna Melt Medium + Salad",
        "zona": "Timur",
        "jarak_km": 6.8,
        "cuaca": 1,
        "jam_sibuk": 1,
        "antrean_dapur": 14,
        "status": OrderStatus.DIANTAR,
        "batch": "timur",
        "minutes_ago": 38,
    },
    {
        "customer_name": "Bayu Firmansyah",
        "menu_summary": "Pizza Pepperoni Regular + Cola",
        "zona": "Timur",
        "jarak_km": 5.6,
        "cuaca": 1,
        "jam_sibuk": 1,
        "antrean_dapur": 14,
        "status": OrderStatus.DIPROSES,
        "batch": "timur",
        "minutes_ago": 36,
    },
    {
        "customer_name": "Lina Marlina",
        "menu_summary": "Pizza Veggie Supreme Medium + Garlic Bread",
        "zona": "Pusat",
        "jarak_km": 2.8,
        "cuaca": 0,
        "jam_sibuk": 0,
        "antrean_dapur": 5,
        "status": OrderStatus.TIBA,
        "batch": "pusat",
        "minutes_ago": 44,
    },
    {
        "customer_name": "Rudi Hartono",
        "menu_summary": "Pizza Meat Lovers Large + Chicken Wings",
        "zona": "Pusat",
        "jarak_km": 3.5,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 8,
        "status": OrderStatus.DIANTAR,
        "batch": "pusat",
        "minutes_ago": 26,
    },
    {
        "customer_name": "Putri Handayani",
        "menu_summary": "Pizza Cheese Lovers Large + Choco Lava",
        "zona": "Pusat",
        "jarak_km": 3.1,
        "cuaca": 0,
        "jam_sibuk": 1,
        "antrean_dapur": 12,
        "status": OrderStatus.DIPROSES,
        "batch": "pusat",
        "minutes_ago": 22,
    },
    {
        "customer_name": "Ahmad Fauzi",
        "menu_summary": "Pizza Super Supreme Large + 2x Cola",
        "zona": "Selatan",
        "jarak_km": 4.4,
        "cuaca": 0,
        "jam_sibuk": 0,
        "antrean_dapur": 6,
        "status": OrderStatus.TIBA,
        "batch": "selatan",
        "minutes_ago": 58,
    },
)


def expected_delivery_minutes(
    jarak_km: float, antrean_dapur: int, cuaca: int, jam_sibuk: int
) -> float:
    """Heuristik waktu pengiriman (menit) untuk membangkitkan data dummy yang konsisten.

    Formula ini adalah placeholder sebelum model ML Fase 2 tersedia. Model regresi
    (scikit-learn) nantinya dilatih dari tabel historical_deliveries dan digunakan
    untuk memprediksi ETA pesanan baru.
    """
    base_prep = 12.0
    travel = 3.4 * jarak_km
    queue = 0.85 * antrean_dapur
    rain = 6.0 if cuaca else 0.0
    peak = 4.5 if jam_sibuk else 0.0
    return base_prep + travel + queue + rain + peak


def estimate_eta_menit(jarak_km: float, antrean_dapur: int, cuaca: int, jam_sibuk: int) -> int:
    """ETA awal (dibulatkan ke menit) untuk pesanan yang di-seed."""
    return max(1, int(round(expected_delivery_minutes(jarak_km, antrean_dapur, cuaca, jam_sibuk))))


def risk_label_untuk(eta_menit: int) -> RiskLabel:
    """Aman jika ETA <= 35 menit; Risiko Telat jika ETA > 35 menit."""
    return RiskLabel.AMAN if eta_menit <= ETA_THRESHOLD_MENIT else RiskLabel.RISIKO_TELAT


def generate_historical_deliveries(
    total: int = TOTAL_HISTORICAL, seed: int = RANDOM_SEED
) -> list[HistoricalDelivery]:
    """Bangkitkan `total` baris riwayat pengiriman dummy yang realistis dan deterministik."""
    rng = random.Random(seed)
    rows: list[HistoricalDelivery] = []

    for _ in range(total):
        zona = rng.choice(ZONES)
        min_km, max_km = ZONE_DISTANCE_KM[zona]
        jarak_km = round(rng.uniform(min_km, max_km), 2)

        # Sekitar 35% pengiriman terjadi pada jam sibuk, 30% saat hujan.
        jam_sibuk = 1 if rng.random() < 0.35 else 0
        cuaca = 1 if rng.random() < 0.30 else 0

        # Antrean dapur cenderung lebih panjang saat jam sibuk.
        antrean_dapur = rng.randint(6, 24) if jam_sibuk else rng.randint(0, 12)

        # Waktu aktual = ekspektasi + noise operasional (sigma 2.6 menit).
        aktual = expected_delivery_minutes(jarak_km, antrean_dapur, cuaca, jam_sibuk)
        aktual += rng.gauss(0.0, 2.6)
        aktual = int(round(min(75.0, max(12.0, aktual))))

        rows.append(
            HistoricalDelivery(
                jarak_km=Decimal(f"{jarak_km:.2f}"),
                antrean_dapur=antrean_dapur,
                cuaca=cuaca,
                jam_sibuk=jam_sibuk,
                waktu_aktual_menit=aktual,
            )
        )

    return rows


def seed_database(session: Session) -> dict[str, int]:
    """Isi session dengan seluruh data dummy lalu commit. Kembalikan ringkasan jumlah baris."""
    now = datetime.now(timezone.utc)

    # 1) Akun demo
    users: dict[str, User] = {}
    for account in DEMO_ACCOUNTS:
        user = User(
            username=account["username"],
            password_hash=hash_password(account["password"]),
            role=account["role"],
            nama_lengkap=account["nama_lengkap"],
        )
        session.add(user)
        users[user.username] = user
    session.flush()

    # 2) Kurir (kurir pertama tertaut ke akun demo "kurir")
    couriers: list[Courier] = []
    for data in COURIER_DATA:
        linked_user = users[data["username"]] if "username" in data else None
        courier = Courier(
            user_id=linked_user.id if linked_user else None,
            nama_kurir=data["nama_kurir"],
            status=data["status"],
            total_antaran=data["total_antaran"],
        )
        session.add(courier)
        couriers.append(courier)
    session.flush()

    # 3) Riwayat pengiriman historis (200 baris)
    historical_rows = generate_historical_deliveries()
    session.add_all(historical_rows)

    # 4) Batch pengantaran
    batches: dict[str, DeliveryBatch] = {}
    for data in BATCH_DATA:
        batch = DeliveryBatch(
            courier_id=couriers[data["courier_index"]].id,
            zona=data["zona"],
            status_batch=data["status_batch"],
            waktu_dibuat=now - timedelta(minutes=data["minutes_ago"]),
        )
        session.add(batch)
        batches[data["key"]] = batch
    session.flush()

    # 5) Pesanan aktif
    orders: list[Order] = []
    for data in ACTIVE_ORDER_DATA:
        eta = estimate_eta_menit(
            data["jarak_km"], data["antrean_dapur"], data["cuaca"], data["jam_sibuk"]
        )
        batch_key = data["batch"]
        order = Order(
            customer_name=data["customer_name"],
            menu_summary=data["menu_summary"],
            zona=data["zona"],
            jarak_km=Decimal(f"{data['jarak_km']:.2f}"),
            cuaca=data["cuaca"],
            jam_sibuk=data["jam_sibuk"],
            antrean_dapur=data["antrean_dapur"],
            predicted_eta=eta,
            risk_label=risk_label_untuk(eta),
            status=data["status"],
            batch_id=batches[batch_key].id if batch_key else None,
            created_at=now - timedelta(minutes=data["minutes_ago"]),
        )
        session.add(order)
        orders.append(order)

    session.commit()

    return {
        "users": len(users),
        "couriers": len(couriers),
        "delivery_batches": len(batches),
        "historical_deliveries": len(historical_rows),
        "orders": len(orders),
    }


def reset_database() -> None:
    """Hapus seluruh tabel lalu buat ulang sesuai model ORM."""
    if engine is None:
        raise RuntimeError("DATABASE_URL belum diatur.")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def main() -> int:
    if engine is None or SessionLocal is None:
        print(
            "GAGAL: DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu isi "
            "connection string PostgreSQL (Neon) Anda.",
            file=sys.stderr,
        )
        return 1

    print("Menyiapkan skema database (drop & create tabel)...")
    try:
        reset_database()
        with SessionLocal() as session:
            summary = seed_database(session)
    except SQLAlchemyError as exc:
        first_line = str(exc).splitlines()[0] if str(exc) else exc.__class__.__name__
        print("GAGAL: tidak dapat terhubung atau menulis ke database.", file=sys.stderr)
        print(f"Detail teknis: {exc.__class__.__name__}: {first_line}", file=sys.stderr)
        print(
            "Periksa DATABASE_URL di file .env (pastikan kredensial Neon benar dan sslmode=require).",
            file=sys.stderr,
        )
        return 1

    print("Seeding selesai:")
    print(f"  - users                : {summary['users']}")
    print(f"  - couriers             : {summary['couriers']}")
    print(f"  - delivery_batches     : {summary['delivery_batches']}")
    print(f"  - historical_deliveries: {summary['historical_deliveries']}")
    print(f"  - orders               : {summary['orders']}")
    print("Akun demo:")
    for account in DEMO_ACCOUNTS:
        print(
            f"  - {account['role'].value:<9} | username: {account['username']:<9} | "
            f"password: {account['password']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
