"""Skrip pelatihan model AI prediksi ETA (RandomForestRegressor).

Mengambil data latih langsung dari tabel ``historical_deliveries`` di database
PostgreSQL (``DATABASE_URL`` dari file .env), membagi data 80% latih / 20% uji,
melatih model, menghitung MAE pada data uji, lalu menyimpan model dan metriknya
ke direktori ``models/``.

Pemakaian:
    python train_model.py
"""

from __future__ import annotations

import sys

from sqlalchemy.exc import SQLAlchemyError

from app.database import SessionLocal
from app.ml.eta import (
    METRICS_PATH,
    MODEL_PATH,
    InsufficientTrainingDataError,
    train_eta_model,
)


def main() -> int:
    if SessionLocal is None:
        print(
            "GAGAL: DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu isi "
            "connection string PostgreSQL (Neon) Anda.",
            file=sys.stderr,
        )
        return 1

    print("Melatih RandomForestRegressor dari tabel historical_deliveries...")
    try:
        with SessionLocal() as session:
            metrics = train_eta_model(session)
    except InsufficientTrainingDataError as exc:
        print(f"GAGAL: {exc}", file=sys.stderr)
        return 1
    except SQLAlchemyError as exc:
        first_line = str(exc).splitlines()[0] if str(exc) else exc.__class__.__name__
        print("GAGAL: tidak dapat membaca data historis dari database.", file=sys.stderr)
        print(f"Detail teknis: {exc.__class__.__name__}: {first_line}", file=sys.stderr)
        print("Periksa DATABASE_URL di file .env.", file=sys.stderr)
        return 1

    params_text = ", ".join(f"{key}={value}" for key, value in metrics["model_params"].items())
    importances_text = ", ".join(
        f"{name}={value:.4f}" for name, value in metrics["feature_importances"].items()
    )

    print("Pelatihan selesai:")
    print(f"  - Model            : {metrics['model_type']} ({params_text})")
    print(
        f"  - Data             : {metrics['n_total']} baris "
        f"(latih {metrics['n_train']}, uji {metrics['n_test']})"
    )
    print(f"  - MAE (data uji)   : {metrics['mae']:.4f} menit")
    print(f"  - RMSE (data uji)  : {metrics['rmse']:.4f} menit")
    print(f"  - R2 (data uji)    : {metrics['r2']:.4f}")
    print(f"  - Importance       : {importances_text}")
    print(f"  - Model disimpan   : {MODEL_PATH}")
    print(f"  - Metrik disimpan  : {METRICS_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
