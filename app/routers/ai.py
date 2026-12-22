"""Endpoint API modul AI: prediksi ETA, evaluasi MAE, dan pelatihan ulang model."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.ml import (
    InsufficientTrainingDataError,
    evaluate_eta_model,
    predict_eta,
    train_eta_model,
)
from app.schemas.ai import (
    EtaEvaluationResponse,
    EtaPredictRequest,
    EtaPredictResponse,
)

router = APIRouter(
    prefix="/api/ai",
    tags=["AI Prediksi ETA"],
    dependencies=[Depends(require_admin)],
)


@router.post(
    "/predict",
    response_model=EtaPredictResponse,
    summary="Prediksi ETA dan label risiko keterlambatan",
)
def predict_eta_endpoint(
    payload: EtaPredictRequest,
    db: Session = Depends(get_db),
) -> EtaPredictResponse:
    """Hitung estimasi waktu tiba (menit) dan label risiko memakai model Random Forest."""
    result = predict_eta(
        jarak_km=payload.jarak_km,
        antrean_dapur=payload.antrean_dapur,
        cuaca=payload.cuaca,
        jam_sibuk=payload.jam_sibuk,
        db=db,
    )
    return EtaPredictResponse(
        predicted_eta=result.predicted_eta,
        risk_label=result.risk_label,
    )


@router.get(
    "/evaluate",
    response_model=EtaEvaluationResponse,
    summary="Evaluasi model AI (MAE pada data uji)",
)
def evaluate_eta_endpoint(
    retrain: bool = Query(
        False,
        description=(
            "Jika true, latih ulang model dari tabel historical_deliveries "
            "sebelum mengembalikan metrik evaluasi."
        ),
    ),
    db: Session = Depends(get_db),
) -> EtaEvaluationResponse:
    """Kembalikan metrik evaluasi model, terutama MAE pada data uji (split 80/20).

    Bila model belum pernah dilatih, endpoint ini otomatis melatih model dari
    data historis di database lalu menyimpan model dan metriknya.
    """
    try:
        metrics = evaluate_eta_model(db, retrain=retrain)
    except InsufficientTrainingDataError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return EtaEvaluationResponse.model_validate(metrics)


@router.post(
    "/train",
    response_model=EtaEvaluationResponse,
    summary="Latih ulang model AI dari data historis",
)
def train_eta_endpoint(db: Session = Depends(get_db)) -> EtaEvaluationResponse:
    """Latih ulang RandomForestRegressor dari tabel historical_deliveries dan simpan model."""
    try:
        metrics = train_eta_model(db)
    except InsufficientTrainingDataError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return EtaEvaluationResponse.model_validate(metrics)
