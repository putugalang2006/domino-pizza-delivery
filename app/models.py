"""Model ORM untuk skema database Domino's Smart Delivery ETA & Route Helper.

Tabel: users, user_sessions, couriers, orders, delivery_batches, historical_deliveries.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UserRole(str, Enum):
    ADMIN = "admin"
    KURIR = "kurir"
    PELANGGAN = "pelanggan"


class CourierStatus(str, Enum):
    TERSEDIA = "Tersedia"
    MENGANTAR = "Mengantar"


class BatchStatus(str, Enum):
    AKTIF = "Aktif"
    SELESAI = "Selesai"


class OrderStatus(str, Enum):
    MENUNGGU = "Menunggu"
    DIPROSES = "Diproses"
    DIANTAR = "Diantar"
    TIBA = "Tiba"


class RiskLabel(str, Enum):
    AMAN = "Aman"
    RISIKO_TELAT = "Risiko Telat"


def _enum_values(enum_cls: type[Enum]) -> list[str]:
    """Simpan nilai enum (bukan nama member) ke PostgreSQL."""
    return [member.value for member in enum_cls]


class User(Base):
    """Akun pengguna aplikasi dengan role admin / kurir / pelanggan."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role", values_callable=_enum_values),
        nullable=False,
        default=UserRole.PELANGGAN,
    )
    nama_lengkap: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    courier: Mapped["Courier | None"] = relationship(back_populates="user")
    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class UserSession(Base):
    """Sesi login berbasis token acak (hanya hash token yang disimpan di database)."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="sessions")


class Courier(Base):
    """Data kurir cabang beserta status ketersediaan dan beban antaran."""

    __tablename__ = "couriers"
    __table_args__ = (
        CheckConstraint("total_antaran >= 0", name="total_antaran_nonnegatif"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True
    )
    nama_kurir: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[CourierStatus] = mapped_column(
        SAEnum(CourierStatus, name="courier_status", values_callable=_enum_values),
        nullable=False,
        default=CourierStatus.TERSEDIA,
        index=True,
    )
    total_antaran: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User | None"] = relationship(back_populates="courier")
    batches: Mapped[list["DeliveryBatch"]] = relationship(back_populates="courier")


class DeliveryBatch(Base):
    """Kelompok pengantaran (batching) untuk satu kurir pada zona yang sama."""

    __tablename__ = "delivery_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    courier_id: Mapped[int] = mapped_column(
        ForeignKey("couriers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    zona: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    status_batch: Mapped[BatchStatus] = mapped_column(
        SAEnum(BatchStatus, name="batch_status", values_callable=_enum_values),
        nullable=False,
        default=BatchStatus.AKTIF,
        index=True,
    )
    waktu_dibuat: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    courier: Mapped["Courier"] = relationship(back_populates="batches")
    orders: Mapped[list["Order"]] = relationship(back_populates="batch")


class Order(Base):
    """Pesanan pelanggan beserta estimasi ETA AI dan status pengiriman."""

    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("jarak_km > 0", name="jarak_km_positif"),
        CheckConstraint("antrean_dapur >= 0", name="antrean_dapur_nonnegatif"),
        CheckConstraint("cuaca IN (0, 1)", name="cuaca_biner"),
        CheckConstraint("jam_sibuk IN (0, 1)", name="jam_sibuk_biner"),
        CheckConstraint("predicted_eta > 0", name="predicted_eta_positif"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_name: Mapped[str] = mapped_column(String(100), nullable=False)
    menu_summary: Mapped[str] = mapped_column(String(255), nullable=False)
    zona: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    jarak_km: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False)
    cuaca: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0 = Cerah, 1 = Hujan
    jam_sibuk: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0 = Normal, 1 = Jam Sibuk
    antrean_dapur: Mapped[int] = mapped_column(Integer, nullable=False)
    predicted_eta: Mapped[int] = mapped_column(Integer, nullable=False)  # menit
    risk_label: Mapped[RiskLabel] = mapped_column(
        SAEnum(RiskLabel, name="risk_label", values_callable=_enum_values),
        nullable=False,
    )
    status: Mapped[OrderStatus] = mapped_column(
        SAEnum(OrderStatus, name="order_status", values_callable=_enum_values),
        nullable=False,
        default=OrderStatus.MENUNGGU,
        index=True,
    )
    batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("delivery_batches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )

    batch: Mapped["DeliveryBatch | None"] = relationship(back_populates="orders")


class HistoricalDelivery(Base):
    """Riwayat pengiriman untuk melatih dan mengevaluasi model regresi ETA."""

    __tablename__ = "historical_deliveries"
    __table_args__ = (
        CheckConstraint("jarak_km > 0", name="jarak_km_positif"),
        CheckConstraint("antrean_dapur >= 0", name="antrean_dapur_nonnegatif"),
        CheckConstraint("cuaca IN (0, 1)", name="cuaca_biner"),
        CheckConstraint("jam_sibuk IN (0, 1)", name="jam_sibuk_biner"),
        CheckConstraint("waktu_aktual_menit > 0", name="waktu_aktual_positif"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    jarak_km: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False)
    antrean_dapur: Mapped[int] = mapped_column(Integer, nullable=False)
    cuaca: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0 = Cerah, 1 = Hujan
    jam_sibuk: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0 = Normal, 1 = Jam Sibuk
    waktu_aktual_menit: Mapped[int] = mapped_column(Integer, nullable=False)
