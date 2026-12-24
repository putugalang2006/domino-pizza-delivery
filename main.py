"""Entrypoint FastAPI untuk Vercel.

Vercel mendeteksi file ini sebagai entrypoint framework FastAPI. Root proyek
ditambahkan ke sys.path agar import ``app.main`` selalu konsisten.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.main import app

__all__ = ["app"]
