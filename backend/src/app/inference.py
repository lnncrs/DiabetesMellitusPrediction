"""Carregamento e inferência de modelo fora da camada HTTP."""

import logging
from typing import Any, Literal

import mlflow.artifacts
import mlflow.sklearn as mlflow_sklearn
import numpy as np
import pandas as pd
from mlflow import MlflowClient

from app.core.config import Settings
from app.explainability import ExplainabilityService
from app.model_card import load_model_card
from app.schemas.model_card import ModelCard

FEATURE_COLUMNS = (
    "gestacoes",
    "glicose_plasmatica",
    "pressao_arterial_diastolica",
    "espessura_triceps",
    "insulina_serica",
    "imc",
    "indice_hereditariedade_diabetes",
    "idade",
)


class ModelUnavailableError(Exception):
    pass


class ModelService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.model: Any = None
        self.model_version: int | None = None
        self.explainability = ExplainabilityService()
        self.model_card: ModelCard | None = None

    @property
    def is_ready(self) -> bool:
        return self.model is not None

    def load(self) -> None:
        self.model = None
        self.model_version = None
        self.explainability.clear()
        self.model_card = None
        if self.settings.mlflow_model_name is None:
            return
        # O MLflow resolve URIs models:/ pelo registro configurado no processo.
        mlflow.set_tracking_uri(str(self.settings.mlflow_tracking_uri))
        mlflow.set_registry_uri(str(self.settings.mlflow_tracking_uri))
        model_version = self._resolve_model_version()
        model_uri = f"models:/{self.settings.mlflow_model_name}/{model_version}"
        local_path = mlflow.artifacts.download_artifacts(
            artifact_uri=model_uri,
            tracking_uri=str(self.settings.mlflow_tracking_uri),
        )
        model: Any = mlflow_sklearn.load_model(local_path)
        if tuple(model.feature_names_in_) != FEATURE_COLUMNS:
            raise ValueError("O modelo não possui o contrato de entradas esperado.")
        if list(model.classes_) != [0, 1]:
            raise ValueError("O modelo não possui as classes esperadas: 0 e 1.")
        self.model = model
        self.model_version = model_version
        try:
            self.model_card = load_model_card(
                MlflowClient(tracking_uri=str(self.settings.mlflow_tracking_uri)),
                self.settings.mlflow_model_name,
                model_version,
                FEATURE_COLUMNS,
            )
        except Exception:
            logging.getLogger(__name__).warning(
                "Cartão ausente ou incompatível; predição permanece disponível.",
                exc_info=True,
            )
        if self.settings.mlflow_evaluation_run_id:
            try:
                self.explainability.load(
                    MlflowClient(tracking_uri=str(self.settings.mlflow_tracking_uri)),
                    self.settings.mlflow_evaluation_run_id,
                    self.settings.mlflow_model_name,
                    model_version,
                    FEATURE_COLUMNS,
                )
            except Exception:
                self.explainability.clear()
                logging.getLogger(__name__).exception(
                    "Não foi possível carregar a avaliação; predição permanece disponível."
                )

    def _resolve_model_version(self) -> int:
        configured_version = self.settings.mlflow_model_version
        if isinstance(configured_version, int):
            return configured_version
        assert configured_version == "latest"
        assert self.settings.mlflow_model_name is not None
        versions = MlflowClient(
            tracking_uri=str(self.settings.mlflow_tracking_uri)
        ).get_latest_versions(self.settings.mlflow_model_name)
        if not versions:
            raise ValueError("Não há versões registradas para o modelo configurado.")
        return max(int(version.version) for version in versions)

    def predict(self, features: dict[str, int | float]) -> tuple[Literal[0, 1], float]:
        if self.model is None:
            raise ModelUnavailableError
        frame = pd.DataFrame([features], columns=pd.Index(FEATURE_COLUMNS))
        predictions = np.asarray(self.model.predict(frame))
        probabilities = np.asarray(self.model.predict_proba(frame), dtype=float)
        if (
            predictions.shape != (1,)
            or predictions[0] not in (0, 1)
            or probabilities.shape != (1, 2)
            or not np.isfinite(probabilities).all()
            or not ((probabilities >= 0) & (probabilities <= 1)).all()
            or not np.isclose(probabilities.sum(), 1)
        ):
            raise ValueError("O modelo retornou uma saída incompatível.")
        predicted_class: Literal[0, 1] = 1 if predictions[0] == 1 else 0
        return predicted_class, float(probabilities[0, 1])
