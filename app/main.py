"""Entry point aplikasi FastAPI.

Fase 1 - fondasi & skema database, Fase 2 - modul AI ETA,
Fase 3 - REST API berbasis role (Admin, Kurir, Pelanggan) + Auto-Assign,
Fase 4 - antarmuka web Admin (HTML + Tailwind CSS + Chart.js),
Fase 5 - antarmuka web Kurir & Pelanggan (total 10 halaman) yang dilayani FastAPI.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Pastikan root proyek ada di sys.path saat Vercel memuat app/main.py sebagai entrypoint.
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from fastapi import FastAPI, Request, status
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import engine
from app.routers.admin import router as admin_router
from app.routers.ai import router as ai_router
from app.routers.auth import router as auth_router
from app.routers.kurir import router as kurir_router
from app.routers.pelanggan import router as pelanggan_router

APP_TITLE = "Domino's Smart Delivery ETA & Route Helper"
APP_VERSION = "0.5.0"

FRONTEND_DIR = BASE_DIR / "frontend"
FRONTEND_ASSETS_DIR = FRONTEND_DIR / "assets"

app = FastAPI(
    title=APP_TITLE,
    description=(
        "Backend API dan antarmuka web untuk manajemen pengiriman Domino's Pizza cabang lokal: "
        "prediksi ETA berbasis machine learning, Auto-Assign & batching rute kurir, "
        "serta REST API berbasis role (Admin, Kurir, Pelanggan)."
    ),
    version=APP_VERSION,
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(kurir_router)
app.include_router(pelanggan_router)
app.include_router(ai_router)

if FRONTEND_ASSETS_DIR.is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_ASSETS_DIR)),
        name="assets",
    )


def _frontend_file(*parts: str) -> FileResponse:
    """Kembalikan FileResponse untuk berkas HTML frontend."""
    return FileResponse(
        FRONTEND_DIR.joinpath(*parts),
        media_type="text/html; charset=utf-8",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/", tags=["Info"])
def root(request: Request):
    """Informasi singkat layanan; browser yang meminta HTML diarahkan ke /login."""
    accept = request.headers.get("accept", "")
    if "text/html" in accept:
        return RedirectResponse(url="/login", status_code=status.HTTP_307_TEMPORARY_REDIRECT)
    return {
        "aplikasi": APP_TITLE,
        "versi": APP_VERSION,
        "dokumentasi": "/docs",
        "health": "/health",
        "login": "/api/auth/login",
        "frontend": "/login",
        "ai_predict": "/api/ai/predict",
        "ai_evaluate": "/api/ai/evaluate",
    }


@app.get("/login", include_in_schema=False)
def login_page() -> FileResponse:
    """Halaman login (pilihan role Admin, Kurir, Pelanggan)."""
    return _frontend_file("login.html")


@app.get("/admin", include_in_schema=False)
def admin_index() -> RedirectResponse:
    """Arahkan /admin ke dashboard admin."""
    return RedirectResponse(url="/admin/dashboard", status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@app.get("/admin/dashboard", include_in_schema=False)
def admin_dashboard_page() -> FileResponse:
    """Halaman Dashboard Admin: KPI, grafik pesanan per jam, status kurir."""
    return _frontend_file("admin", "dashboard.html")


@app.get("/admin/orders", include_in_schema=False)
def admin_orders_page() -> FileResponse:
    """Halaman Manajemen Pesanan: tabel pesanan dan tambah/edit/hapus."""
    return _frontend_file("admin", "orders.html")


@app.get("/admin/ai", include_in_schema=False)
def admin_ai_page() -> FileResponse:
    """Halaman Panel AI: simulasi prediksi ETA dan evaluasi model (MAE)."""
    return _frontend_file("admin", "ai.html")


@app.get("/admin/auto-assign", include_in_schema=False)
def admin_auto_assign_page() -> FileResponse:
    """Halaman Auto-Assign & Pengelompokan Rute Kurir."""
    return _frontend_file("admin", "auto-assign.html")


@app.get("/admin/couriers", include_in_schema=False)
def admin_couriers_page() -> FileResponse:
    """Halaman Manajemen Kurir: tambah/edit kurir dan beban kerja."""
    return _frontend_file("admin", "couriers.html")


@app.get("/kurir", include_in_schema=False)
def kurir_index() -> RedirectResponse:
    """Arahkan /kurir ke dashboard kurir."""
    return RedirectResponse(url="/kurir/dashboard", status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@app.get("/kurir/dashboard", include_in_schema=False)
def kurir_dashboard_page() -> FileResponse:
    """Halaman Dashboard Kurir: daftar batch dan pesanan aktif yang ditugaskan."""
    return _frontend_file("kurir", "dashboard.html")


@app.get("/kurir/delivery", include_in_schema=False)
def kurir_delivery_page() -> FileResponse:
    """Halaman Detail Pengantaran Kurir: update status pesanan berurutan."""
    return _frontend_file("kurir", "delivery.html")


@app.get("/pelanggan", include_in_schema=False)
def pelanggan_index() -> RedirectResponse:
    """Arahkan /pelanggan ke dashboard pelanggan."""
    return RedirectResponse(url="/pelanggan/dashboard", status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@app.get("/pelanggan/dashboard", include_in_schema=False)
def pelanggan_dashboard_page() -> FileResponse:
    """Halaman Pelacakan Pesanan Pelanggan: Domino's Tracker + prediksi ETA AI."""
    return _frontend_file("pelanggan", "dashboard.html")


@app.get("/pelanggan/order", include_in_schema=False)
def pelanggan_order_page() -> FileResponse:
    """Halaman Pemesanan Baru Pelanggan: pilihan menu, zona/jarak, dan cuaca."""
    return _frontend_file("pelanggan", "order.html")


@app.get("/health", tags=["Info"])
def health_check() -> JSONResponse:
    """Cek kesehatan aplikasi sekaligus koneksi ke database."""
    if engine is None:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "error",
                "database": "belum dikonfigurasi",
                "detail": (
                    "Atur environment variable DATABASE_URL (connection string Neon/PostgreSQL) "
                    "di pengaturan proyek Vercel, lalu redeploy."
                ),
            },
        )

    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "error", "database": "tidak terhubung"},
        )
    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content={"status": "ok", "database": "terhubung"},
    )
