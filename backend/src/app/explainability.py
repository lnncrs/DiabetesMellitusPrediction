"""Artefatos confiáveis do notebook 04, carregados uma vez por processo."""

import json
import logging
from importlib.metadata import version
from pathlib import Path
from typing import Any

import cloudpickle
import numpy as np
import pandas as pd
from mlflow import MlflowClient

from app.schemas.explanation import Explanation, FeatureContribution, GlobalReport

logger = logging.getLogger(__name__)


class ExplainabilityService:
    def __init__(self) -> None:
        self.explainer: Any = None
        self.report: GlobalReport | None = None

    def clear(self) -> None:
        self.explainer = None
        self.report = None

    def load(
        self,
        client: MlflowClient,
        run_id: str,
        model_name: str,
        model_version: int,
        feature_columns: tuple[str, ...],
    ) -> None:
        self.clear()
        run = client.get_run(run_id)
        if run.info.status != "FINISHED":
            raise ValueError("A avaliação não está concluída.")
        report = GlobalReport.model_validate_json(
            Path(
                client.download_artifacts(run_id, "reports/global_report.json")
            ).read_text(encoding="utf-8")
        )
        registered = client.get_model_version(model_name, str(model_version))
        if (
            report.model_name != model_name
            or report.model_version != model_version
            or report.evaluation_run_id != run_id
            or report.training_run_id != registered.run_id
            or report.explained_rows > report.test_rows
            or len(report.feature_importance) != len(feature_columns)
            or {item.feature for item in report.feature_importance}
            != set(feature_columns)
        ):
            raise ValueError("A avaliação não corresponde ao modelo carregado.")
        training = client.get_run(report.training_run_id)
        if training.data.tags.get("dataset_sha256") != report.dataset_sha256:
            raise ValueError("A avaliação não corresponde aos dados de treinamento.")
        versions = json.loads(
            Path(client.download_artifacts(run_id, "metadata/versions.json")).read_text(
                encoding="utf-8"
            )
        )
        for package in (
            "mlflow",
            "shap",
            "xgboost",
            "numpy",
            "pandas",
            "scikit-learn",
            "cloudpickle",
        ):
            if versions.get(package) != version(package):
                raise ValueError(f"Versão incompatível para o explicador: {package}.")
        # O run_id é configuração do operador, nunca um parâmetro da requisição.
        # Pickles executam código: somente o registro confiável do projeto é aceito.
        path = client.download_artifacts(run_id, "explainer/explainer.pkl")
        with Path(path).open("rb") as stream:
            explainer = cloudpickle.load(stream)
        if getattr(explainer, "data_feature_names", None) != list(feature_columns):
            raise ValueError("O explicador não possui as entradas esperadas.")
        if explainer.model.model_output != "probability":
            raise ValueError("O explicador não usa escala de probabilidade.")
        self.explainer = explainer
        self.report = report

    def explain(self, frame: pd.DataFrame, probability: float) -> Explanation:
        if self.explainer is None or self.report is None:
            return Explanation()
        try:
            result = self.explainer(frame)
            values = np.asarray(result.values, dtype=float)
            base = np.asarray(result.base_values, dtype=float)
            if values.shape != frame.shape or base.size != 1:
                raise ValueError("Formato SHAP incompatível.")
            base_value = float(base.reshape(-1)[0])
            if not np.isfinite(values).all() or not np.isclose(
                base_value + values.sum(), probability, atol=1e-5, rtol=0
            ):
                raise ValueError("A explicação não reproduz a probabilidade prevista.")
            return Explanation(
                status="available",
                evaluation_run_id=self.report.evaluation_run_id,
                base_value=base_value,
                features=[
                    FeatureContribution(
                        name=name,
                        value=float(frame.iloc[0][name]),
                        contribution=float(values[0, column]),
                    )
                    for column, name in enumerate(frame.columns)
                ],
            )
        except Exception:
            logger.exception("Não foi possível explicar a predição.")
            return Explanation()
