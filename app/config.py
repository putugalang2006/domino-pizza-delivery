"""Konfigurasi aplikasi dan pemuatan environment variable dari file .env."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Muat .env dari root proyek. Variabel environment yang sudah diset dari luar
# (misalnya saat deployment di platform cloud) tidak akan ditimpa.
load_dotenv(BASE_DIR / ".env")


# Nama environment variable yang umum disediakan integrasi PostgreSQL/Neon di Vercel.
DATABASE_URL_ENV_KEYS = (
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
    "NEON_DATABASE_URL",
)


def normalize_database_url(url: str) -> str:
    """Pastikan URL PostgreSQL memakai driver psycopg2 yang menjadi dependensi proyek."""
    url = url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    if url.startswith("postgresql+psycopg://"):
        return "postgresql+psycopg2://" + url[len("postgresql+psycopg://") :]
    return url


def get_database_url_optional() -> str:
    """Ambil URL database dari environment tanpa menggagalkan import aplikasi."""
    for key in DATABASE_URL_ENV_KEYS:
        value = os.getenv(key, "").strip()
        if value:
            return normalize_database_url(value)
    return ""


def get_database_url() -> str:
    """Ambil DATABASE_URL dari environment dan validasi keberadaannya."""
    url = get_database_url_optional()
    if not url:
        raise RuntimeError(
            "DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu isi "
            "connection string PostgreSQL (Neon) Anda, atau atur environment "
            "variable DATABASE_URL di pengaturan proyek Vercel."
        )
    return url


# Sengaja tidak langsung raise saat import: halaman statis/login tetap dapat
# dimuat di Vercel dan endpoint database mengembalikan 503 yang jelas bila env belum diatur.
DATABASE_URL = get_database_url_optional()
