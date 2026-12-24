"""Modul AI prediksi ETA pengiriman menggunakan RandomForestRegressor (scikit-learn).

Alur kerja:
1. Muat data latih langsung dari tabel ``historical_deliveries`` (PostgreSQL/Neon).
2. Bagi data menjadi 80% latih dan 20% uji (``random_state=42``).
3. Latih ``RandomForestRegressor`` dengan fitur ``jarak_km``, ``antrean_dapur``,
   ``cuaca`` (0=Cerah, 1=Hujan), dan ``jam_sibuk`` (0=Normal, 1=Jam Sibuk).
4. Hitung metrik evaluasi pada data uji, terutama MAE (Mean Absolute Error).
5. Simpan model (``.joblib``) dan metadata metrik (``.json``) ke direktori ``models/``.
6. Prediksi ETA (menit, dibulatkan ke bilangan bulat) + label risiko keterlambatan.
"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import train_test_split
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import BASE_DIR
from app.database import SessionLocal
from app.models import HistoricalDelivery, RiskLabel

# Urutan fitur wajib konsisten antara pelatihan dan prediksi.
FEATURE_COLUMNS: tuple[str, ...] = ("jarak_km", "antrean_dapur", "cuaca", "jam_sibuk")
TARGET_COLUMN = "waktu_aktual_menit"

# PRD: Aman jika ETA <= 35 menit, Risiko Telat jika ETA > 35 menit.
ETA_RISK_THRESHOLD_MENIT = 35

TEST_SIZE = 0.2  # split 80% latih / 20% uji
RANDOM_STATE = 42
MIN_TRAINING_ROWS = 10  # minimal baris agar split dan pelatihan bermakna

def _is_directory_writable(path: Path) -> bool:
    """Coba buat direktori dan file probe kecil untuk memastikan path dapat ditulis."""
    probe: Path | None = None
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe = path / f".write-test-{os.getpid()}-{threading.get_ident()}"
        probe.write_bytes(b"")
        probe.unlink(missing_ok=True)
        return True
    except OSError:
        return False


def _resolve_model_dir() -> Path:
    """Pilih direktori artefak model yang writable.

    - ETA_MODEL_DIR (opsional) dihormati untuk pengujian/override.
    - Di Vercel filesystem proyek read-only, jadi langsung gunakan /tmp/models.
    - Di lingkungan lokal, gunakan models/ bila writable; jika tidak, fallback /tmp/models.
    """
    override = os.getenv("ETA_MODEL_DIR", "").strip()
    if override:
        return Path(override)

    default_dir = Path("/tmp/models") if os.getenv("VERCEL") else BASE_DIR / "models"
    if _is_directory_writable(default_dir):
        return default_dir

    fallback_dir = Path("/tmp/models")
    if fallback_dir != default_dir and _is_directory_writable(fallback_dir):
        return fallback_dir
    return default_dir


# Direktori artefak model dapat dioverride lewat env ETA_MODEL_DIR (mis. untuk pengujian).
MODEL_DIR = _resolve_model_dir()
MODEL_PATH = MODEL_DIR / "eta_random_forest.joblib"
METRICS_PATH = MODEL_DIR / "eta_metrics.json"

# Di Vercel batasi n_jobs=1 agar tidak spawn proses joblib yang boros memori/CPU.
DEFAULT_N_JOBS = "1" if os.getenv("VERCEL") else "-1"
MODEL_PARAMS: dict[str, Any] = {
    "n_estimators": 300,
    "max_depth": None,
    "min_samples_leaf": 1,
    "max_features": 1.0,
    "random_state": RANDOM_STATE,
    "n_jobs": int(os.getenv("ETA_MODEL_N_JOBS", DEFAULT_N_JOBS)),
}

_artifact_lock = threading.RLock()
_cached_model: RandomForestRegressor | None = None
_cached_model_path: Path | None = None
_cached_model_mtime_ns: int | None = None
_cached_metrics: dict[str, Any] | None = None


class InsufficientTrainingDataError(ValueError):
    """Dilempar ketika tabel historical_deliveries belum memiliki cukup baris."""


@dataclass(frozen=True)
class EtaPrediction:
    """Hasil prediksi ETA untuk satu pesanan."""

    predicted_eta: int
    risk_label: RiskLabel


def classify_risk(eta_menit: int) -> RiskLabel:
    """Tentukan label risiko: Aman jika ETA <= 35 menit, Risiko Telat jika > 35 menit."""
    return RiskLabel.AMAN if eta_menit <= ETA_RISK_THRESHOLD_MENIT else RiskLabel.RISIKO_TELAT


def load_training_data(db: Session) -> tuple[np.ndarray, np.ndarray]:
    """Ambil data latih langsung dari tabel ``historical_deliveries``.

    Returns:
        (X, y) dengan X berbentuk (n, 4) berisi fitur model dan y berbentuk (n,)
        berisi waktu aktual pengiriman (menit).
    """
    stmt = (
        select(
            HistoricalDelivery.jarak_km,
            HistoricalDelivery.antrean_dapur,
            HistoricalDelivery.cuaca,
            HistoricalDelivery.jam_sibuk,
            HistoricalDelivery.waktu_aktual_menit,
        )
        .order_by(HistoricalDelivery.id)
    )
    rows = db.execute(stmt).all()

    if len(rows) < MIN_TRAINING_ROWS:
        raise InsufficientTrainingDataError(
            f"Data historis tidak cukup: ditemukan {len(rows)} baris, minimal "
            f"{MIN_TRAINING_ROWS} baris. Jalankan `python seed.py` terlebih dahulu."
        )

    features = np.asarray(
        [
            [float(jarak_km), int(antrean_dapur), int(cuaca), int(jam_sibuk)]
            for jarak_km, antrean_dapur, cuaca, jam_sibuk, _ in rows
        ],
        dtype=float,
    )
    target = np.asarray([int(waktu_aktual) for *_, waktu_aktual in rows], dtype=float)

    if not np.isfinite(features).all() or not np.isfinite(target).all():
        raise ValueError("Data historis mengandung nilai tidak valid (NaN/Inf).")

    return features, target


def _save_artifacts(model: RandomForestRegressor, metrics: dict[str, Any]) -> None:
    """Simpan model dan metrik ke disk lalu perbarui cache di memori.

    Jika disk read-only/penuh (misalnya filesystem fungsi Vercel), error OSError
    tidak boleh menggagalkan prediksi: model dan metrik tetap disimpan di memori.
    """
    global _cached_model, _cached_model_path, _cached_model_mtime_ns, _cached_metrics

    with _artifact_lock:
        # Cache lebih dulu agar model tetap dapat dipakai meskipun penulisan disk gagal.
        _cached_model = model
        _cached_model_path = MODEL_PATH
        _cached_metrics = metrics

        try:
            MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
            METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)

            joblib.dump(model, MODEL_PATH)
            METRICS_PATH.write_text(
                json.dumps(metrics, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
            )
            _cached_model_mtime_ns = MODEL_PATH.stat().st_mtime_ns
        except OSError:
            _cached_model_mtime_ns = None


def train_eta_model(
    db: Session,
    *,
    test_size: float = TEST_SIZE,
    random_state: int = RANDOM_STATE,
) -> dict[str, Any]:
    """Latih RandomForestRegressor dari data historis, evaluasi pada data uji, lalu simpan model.

    Args:
        db: Session SQLAlchemy yang terhubung ke database proyek.
        test_size: Proporsi data uji (default 0.2 = 20%).
        random_state: Seed agar split dan model reproducible.

    Returns:
        Dictionary metrik evaluasi (``mae``, ``rmse``, ``r2``, jumlah data, feature
        importance, parameter model, dan waktu pelatihan).
    """
    features, target = load_training_data(db)

    X_train, X_test, y_train, y_test = train_test_split(
        features, target, test_size=test_size, random_state=random_state
    )

    params = {**MODEL_PARAMS, "random_state": random_state}
    model = RandomForestRegressor(**params)
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    mae = float(mean_absolute_error(y_test, y_pred))
    rmse = float(root_mean_squared_error(y_test, y_pred))
    r2 = float(r2_score(y_test, y_pred))

    feature_importances = {
        name: round(float(importance), 4)
        for name, importance in zip(FEATURE_COLUMNS, model.feature_importances_)
    }

    metrics: dict[str, Any] = {
        "model_type": type(model).__name__,
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "n_total": int(len(target)),
        "n_train": int(len(y_train)),
        "n_test": int(len(y_test)),
        "test_size": test_size,
        "random_state": random_state,
        "features": list(FEATURE_COLUMNS),
        "target": TARGET_COLUMN,
        "eta_threshold_menit": ETA_RISK_THRESHOLD_MENIT,
        "feature_importances": feature_importances,
        "model_params": params,
        "data_source": "historical_deliveries",
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    _save_artifacts(model, metrics)
    return metrics


def _load_cached_model() -> RandomForestRegressor | None:
    """Muat model dari disk (cache di memori, reload otomatis jika file berubah)."""
    global _cached_model, _cached_model_path, _cached_model_mtime_ns

    with _artifact_lock:
        # Model yang gagal disimpan ke disk tetap valid untuk dipakai dari memori.
        if (
            _cached_model is not None
            and _cached_model_path == MODEL_PATH
            and _cached_model_mtime_ns is None
        ):
            return _cached_model

        try:
            mtime_ns = MODEL_PATH.stat().st_mtime_ns
        except OSError:
            if _cached_model is not None and _cached_model_path == MODEL_PATH:
                return _cached_model
            return None

        if (
            _cached_model is not None
            and _cached_model_path == MODEL_PATH
            and _cached_model_mtime_ns == mtime_ns
        ):
            return _cached_model

        try:
            model = joblib.load(MODEL_PATH)
        except OSError:
            if _cached_model is not None and _cached_model_path == MODEL_PATH:
                return _cached_model
            return None
        if not hasattr(model, "predict"):
            raise RuntimeError(f"Artefak model di {MODEL_PATH} tidak valid.")

        _cached_model = model
        _cached_model_path = MODEL_PATH
        _cached_model_mtime_ns = mtime_ns
        return model


def get_saved_metrics() -> dict[str, Any] | None:
    """Baca metrik evaluasi terakhir yang tersimpan, atau None jika belum ada/rusak."""
    try:
        raw = METRICS_PATH.read_text(encoding="utf-8")
    except OSError:
        return None

    try:
        metrics = json.loads(raw)
    except json.JSONDecodeError:
        return None

    if not isinstance(metrics, dict) or "mae" not in metrics:
        return None
    return metrics


def _ensure_model(db: Session | None = None) -> RandomForestRegressor:
    """Ambil model dari artefak; jika belum ada, latih dulu dari data historis."""
    model = _load_cached_model()
    if model is not None:
        return model

    if db is None:
        if SessionLocal is None:
            raise RuntimeError(
                "DATABASE_URL belum diatur sehingga model tidak dapat dilatih dari data historis."
            )
        with SessionLocal() as session:
            train_eta_model(session)
    else:
        train_eta_model(db)

    model = _load_cached_model()
    if model is None:
        raise RuntimeError("Model ETA tidak tersedia setelah pelatihan.")
    return model


def evaluate_eta_model(db: Session, *, retrain: bool = False) -> dict[str, Any]:
    """Kembalikan metrik evaluasi model (termasuk MAE) pada data split 80/20.

    Bila artefak model/metrik belum tersedia, model akan dilatih terlebih dahulu
    dari tabel ``historical_deliveries``. Gunakan ``retrain=True`` untuk memaksa
    pelatihan ulang (misalnya setelah data historis diperbarui).
    """
    if not retrain:
        if MODEL_PATH.exists():
            metrics = get_saved_metrics()
            if metrics is not None:
                return metrics
        if _cached_metrics is not None:
            return _cached_metrics
    return train_eta_model(db)


def predict_eta(
    jarak_km: float,
    antrean_dapur: int,
    cuaca: int,
    jam_sibuk: int,
    *,
    db: Session | None = None,
) -> EtaPrediction:
    """Prediksi ETA (menit, dibulatkan) dan label risiko untuk satu pengiriman.

    Args:
        jarak_km: Jarak pengiriman dari cabang ke pelanggan (km, > 0).
        antrean_dapur: Jumlah pesanan aktif di antrean dapur (>= 0).
        cuaca: 0 = Cerah, 1 = Hujan.
        jam_sibuk: 0 = Normal, 1 = Jam Sibuk.
        db: Session opsional; dipakai untuk melatih model bila artefak belum ada.

    Returns:
        EtaPrediction(predicted_eta, risk_label).
    """
    jarak_km = float(jarak_km)
    if jarak_km <= 0:
        raise ValueError("jarak_km harus lebih besar dari 0.")
    if antrean_dapur < 0:
        raise ValueError("antrean_dapur tidak boleh negatif.")
    if cuaca not in (0, 1):
        raise ValueError("cuaca harus 0 (Cerah) atau 1 (Hujan).")
    if jam_sibuk not in (0, 1):
        raise ValueError("jam_sibuk harus 0 (Normal) atau 1 (Jam Sibuk).")

    model = _ensure_model(db)
    features = np.asarray(
        [[jarak_km, float(antrean_dapur), float(cuaca), float(jam_sibuk)]], dtype=float
    )
    raw_prediction = float(model.predict(features)[0])
    eta_menit = max(1, int(round(raw_prediction)))
    return EtaPrediction(predicted_eta=eta_menit, risk_label=classify_risk(eta_menit))
