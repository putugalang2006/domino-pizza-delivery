"""Entry point aplikasi FastAPI (Fase 1 - fondasi, Fase 2 - modul AI ETA)."""

from __future__ import annotations

from fastapi import FastAPI, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import engine
from app.routers.ai import router as ai_router

APP_TITLE = "Domino's Smart Delivery ETA & Route Helper"
APP_VERSION = "0.2.0"

app = FastAPI(
    title=APP_TITLE,
    description=(
        "Backend API untuk manajemen pengiriman Domino's Pizza cabang lokal: "
        "prediksi ETA berbasis machine learning dan pengelompokan rute kurir."
    ),
    version=APP_VERSION,
)

app.include_router(ai_router)


@app.get("/", tags=["Info"])
def root() -> dict[str, str]:
    """Informasi singkat layanan."""
    return {
        "aplikasi": APP_TITLE,
        "versi": APP_VERSION,
        "dokumentasi": "/docs",
        "health": "/health",
        "ai_predict": "/api/ai/predict",
        "ai_evaluate": "/api/ai/evaluate",
    }


@app.get("/health", tags=["Info"])
def health_check() -> JSONResponse:
    """Cek kesehatan aplikasi sekaligus koneksi ke database."""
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
