"""Konfigurasi aplikasi dan pemuatan environment variable dari file .env."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Muat .env dari root proyek. Variabel environment yang sudah diset dari luar
# (misalnya saat deployment di platform cloud) tidak akan ditimpa.
load_dotenv(BASE_DIR / ".env")


def normalize_database_url(url: str) -> str:
    """Pastikan URL PostgreSQL memakai driver psycopg2 yang menjadi dependensi proyek."""
    url = url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


def get_database_url() -> str:
    """Ambil DATABASE_URL dari environment dan validasi keberadaannya."""
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError(
            "DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu isi "
            "connection string PostgreSQL (Neon) Anda."
        )
    return normalize_database_url(url)


DATABASE_URL = get_database_url()
