from typing import Annotated

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException

from app.dependencies import get_model_service
from app.inference import FEATURE_COLUMNS, ModelService, ModelUnavailableError
from app.schemas.model_card import ModelOverview
from app.schemas.prediction import PredictionInput, PredictionOutput

router = APIRouter(tags=["prediction"])


@router.post(
    "/predict",
    response_model=PredictionOutput,
    summary="Predição didática com a versão configurada no MLflow",
    responses={503: {"description": "Modelo indisponível"}},
)
def predict(
    inputs: PredictionInput,
    service: Annotated[ModelService, Depends(get_model_service)],
) -> PredictionOutput:
    try:
        predicted_class, probability = service.predict(inputs.model_dump())
    except ModelUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail="Modelo indisponível. Confira a configuração e reinicie a API.",
        ) from exc
    assert service.settings.mlflow_model_name is not None
    assert service.model_version is not None
    return PredictionOutput(
        predicted_class=predicted_class,
        probability_diabetes=probability,
        model_name=service.settings.mlflow_model_name,
        model_version=service.model_version,
        explanation=service.explainability.explain(
            pd.DataFrame([inputs.model_dump()], columns=pd.Index(FEATURE_COLUMNS)),
            probability,
        ),
    )


@router.get("/model/report", response_model=ModelOverview, tags=["explainability"])
def model_report(
    service: Annotated[ModelService, Depends(get_model_service)],
) -> ModelOverview:
    if not service.is_ready or service.model_version is None:
        raise HTTPException(status_code=503, detail="Relatório do modelo indisponível.")
    assert service.settings.mlflow_model_name is not None
    return ModelOverview(
        model_name=service.settings.mlflow_model_name,
        model_version=service.model_version,
        model_card=service.model_card,
        evaluation=service.explainability.report,
    )
