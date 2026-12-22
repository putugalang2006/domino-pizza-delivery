"""Skema Pydantic untuk endpoint modul AI prediksi ETA."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models import RiskLabel


class EtaPredictRequest(BaseModel):
    """Input fitur untuk prediksi ETA."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "jarak_km": 4.2,
                "antrean_dapur": 8,
                "cuaca": 1,
                "jam_sibuk": 1,
            }
        }
    )

    jarak_km: float = Field(
        ..., gt=0, le=100, description="Jarak pengiriman dari cabang ke pelanggan (km)"
    )
    antrean_dapur: int = Field(
        ..., ge=0, le=500, description="Jumlah pesanan aktif yang sedang diproses di dapur"
    )
    cuaca: int = Field(..., ge=0, le=1, description="Kondisi cuaca: 0 = Cerah, 1 = Hujan")
    jam_sibuk: int = Field(
        ..., ge=0, le=1, description="Waktu pengiriman: 0 = Normal, 1 = Jam Sibuk"
    )


class EtaPredictResponse(BaseModel):
    """Output prediksi: ETA dalam menit dan label risiko keterlambatan."""

    predicted_eta: int = Field(
        ..., ge=1, description="Estimasi waktu tiba dalam menit (dibulatkan ke bilangan bulat)"
    )
    risk_label: RiskLabel = Field(
        ...,
        description="Aman jika ETA <= 35 menit; Risiko Telat jika ETA > 35 menit",
    )


class EtaEvaluationResponse(BaseModel):
    """Metrik evaluasi model pada data uji (split 80% latih / 20% uji)."""

    model_type: str = Field(..., description="Algoritma model (RandomForestRegressor)")
    mae: float = Field(..., description="Mean Absolute Error pada data uji (menit)")
    rmse: float = Field(..., description="Root Mean Squared Error pada data uji (menit)")
    r2: float = Field(..., description="Koefisien determinasi R2 pada data uji")
    n_total: int = Field(..., description="Jumlah seluruh baris data historis")
    n_train: int = Field(..., description="Jumlah baris data latih")
    n_test: int = Field(..., description="Jumlah baris data uji")
    test_size: float = Field(..., description="Proporsi data uji")
    random_state: int = Field(..., description="Seed split dan model")
    features: list[str] = Field(..., description="Nama fitur input model")
    target: str = Field(..., description="Nama kolom target")
    eta_threshold_menit: int = Field(..., description="Ambang batas label risiko (menit)")
    feature_importances: dict[str, float] = Field(
        ..., description="Kepentingan fitur pada model Random Forest"
    )
    model_params: dict[str, Any] = Field(..., description="Hyperparameter model")
    data_source: str = Field(..., description="Tabel sumber data latih")
    trained_at: datetime = Field(..., description="Waktu pelatihan model (UTC)")
