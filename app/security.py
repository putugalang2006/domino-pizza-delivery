"""Helper keamanan untuk hashing dan verifikasi password."""

from __future__ import annotations

import bcrypt


def hash_password(password: str) -> str:
    """Hash password dengan bcrypt (salt acak, cost default)."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verifikasi password terhadap hash bcrypt. Mengembalikan False jika hash tidak valid."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False
