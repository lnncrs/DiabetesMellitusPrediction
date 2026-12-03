import json
from importlib.metadata import version
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import cloudpickle
import numpy as np
import pandas as pd
import pytest
import shap
from fastapi.testclient import TestClient
from sklearn.pipeline import Pipeline
from xgboost import XGBClassifier

from app.core.config import Settings
from app.explainability import ExplainabilityService
from app.inference import FEATURE_COLUMNS
from app.main import create_app

RUN_ID = "e" * 32


@pytest.fixture
def artifacts(tmp_path: Path):
    rng = np.random.default_rng(42)
    frame = pd.DataFrame(rng.uniform(1, 50, (40, 8)), columns=pd.Index(FEATURE_COLUMNS))
    for name in FEATURE_COLUMNS:
        if name not in ("imc", "indice_hereditariedade_diabetes"):
            frame[name] = frame[name].astype(int)
    model = Pipeline(
        [("classifier", XGBClassifier(n_estimators=5, max_depth=2, n_jobs=1))]
    )
    model.fit(frame, (frame.glicose_plasmatica > 25).astype(int))
    explainer = shap.TreeExplainer(
        model.named_steps["classifier"],
        data=frame.head(10),
        feature_perturbation="interventional",
        model_output="probability",
    )
    report = {
        "schema_version": 1,
        "model_name": "model",
        "model_version": 1,
        "training_run_id": "training",
        "evaluation_run_id": RUN_ID,
        "dataset_sha256": "hash",
        "output_scale": "probability_class_1",
        "metrics": {"accuracy_score": 0.8},
        "test_rows": 20,
        "explained_rows": 10,
        "feature_importance": [
            {"feature": name, "mean_abs_shap": 0.01} for name in FEATURE_COLUMNS
        ],
        "limitations": ["Uso educacional."],
    }
    versions = {
        p: version(p)
        for p in (
            "mlflow",
            "shap",
            "xgboost",
            "numpy",
            "pandas",
            "scikit-learn",
            "cloudpickle",
        )
    }
    paths = {}
    for name, value in (
        ("reports/global_report.json", report),
        ("metadata/versions.json", versions),
    ):
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value), encoding="utf8")
        paths[name] = str(path)
    path = tmp_path / "explainer.pkl"
    path.write_bytes(cloudpickle.dumps(explainer))
    paths["explainer/explainer.pkl"] = str(path)
    client = Mock()
    client.get_run.side_effect = lambda run_id: SimpleNamespace(
        info=SimpleNamespace(status="FINISHED"),
        data=SimpleNamespace(tags={"dataset_sha256": "hash"}),
    )
    client.get_model_version.return_value = SimpleNamespace(run_id="training")
    client.download_artifacts.side_effect = lambda run_id, name: paths[name]
    return model, frame.iloc[0].to_dict(), client, paths


def test_real_shap_prediction_and_report(artifacts, monkeypatch):
    model, sample, registry, _ = artifacts
    for name in FEATURE_COLUMNS:
        if name not in ("imc", "indice_hereditariedade_diabetes"):
            sample[name] = int(sample[name])
    monkeypatch.setattr("app.inference.MlflowClient", Mock(return_value=registry))
    monkeypatch.setattr(
        "app.inference.mlflow.artifacts.download_artifacts", Mock(return_value="model")
    )
    monkeypatch.setattr(
        "app.inference.mlflow_sklearn.load_model", Mock(return_value=model)
    )
    settings = Settings(
        mlflow_model_name="model",
        mlflow_model_version=1,
        mlflow_evaluation_run_id=RUN_ID,
    )
    with TestClient(create_app(settings)) as client:
        for _ in range(2):
            response = client.post("/api/predict", json=sample)
            assert response.status_code == 200
            result = response.json()
            explanation = result["explanation"]
            assert explanation["status"] == "available"
            assert len(explanation["features"]) == 8
            assert explanation["evaluation_run_id"] == RUN_ID
            assert explanation["base_value"] + sum(
                f["contribution"] for f in explanation["features"]
            ) == pytest.approx(result["probability_diabetes"], abs=1e-5)
            assert {f["name"]: f["value"] for f in explanation["features"]} == sample
        report = client.get("/api/model/report")
        assert report.status_code == 200
        assert report.json()["model_version"] == 1
        assert report.json()["evaluation"]["evaluation_run_id"] == RUN_ID
        assert report.json()["model_card"] is None
        assert "background_indices" not in report.json()
    assert registry.download_artifacts.call_count == 3


@pytest.mark.parametrize(
    "change",
    [
        {"model_version": 2},
        {"training_run_id": "other"},
        {"evaluation_run_id": "other"},
        {"dataset_sha256": "other"},
        {"output_scale": "raw"},
        {"metrics": {"accuracy": float("nan")}},
    ],
)
def test_rejects_mismatched_metadata_before_unpickling(artifacts, monkeypatch, change):
    _, _, registry, paths = artifacts
    path = Path(paths["reports/global_report.json"])
    report = json.loads(path.read_text())
    path.write_text(json.dumps({**report, **change}))
    load = Mock()
    monkeypatch.setattr("app.explainability.cloudpickle.load", load)
    service = ExplainabilityService()
    with pytest.raises(ValueError):
        service.load(registry, RUN_ID, "model", 1, FEATURE_COLUMNS)
    load.assert_not_called()
    assert service.report is None


def test_rejects_dependency_mismatch_before_unpickling(artifacts, monkeypatch):
    _, _, registry, paths = artifacts
    Path(paths["metadata/versions.json"]).write_text('{"shap": "wrong"}')
    load = Mock()
    monkeypatch.setattr("app.explainability.cloudpickle.load", load)
    with pytest.raises(ValueError):
        ExplainabilityService().load(registry, RUN_ID, "model", 1, FEATURE_COLUMNS)
    load.assert_not_called()


def test_explanation_failure_keeps_prediction_available(artifacts, monkeypatch):
    model, _, registry, _ = artifacts
    registry.download_artifacts.side_effect = RuntimeError("secret artifact path")
    monkeypatch.setattr("app.inference.MlflowClient", Mock(return_value=registry))
    monkeypatch.setattr(
        "app.inference.mlflow.artifacts.download_artifacts", Mock(return_value="model")
    )
    monkeypatch.setattr(
        "app.inference.mlflow_sklearn.load_model", Mock(return_value=model)
    )
    sample = {name: 10 for name in FEATURE_COLUMNS}
    with TestClient(
        create_app(
            Settings(
                mlflow_model_name="model",
                mlflow_model_version=1,
                mlflow_evaluation_run_id=RUN_ID,
            )
        )
    ) as client:
        assert client.get("/api/health/ready").status_code == 200
        response = client.post("/api/predict", json=sample)
        assert response.status_code == 200
        assert response.json()["explanation"]["status"] == "unavailable"
        assert "secret" not in response.text
        assert client.get("/api/model/report").json()["evaluation"] is None


def test_inconsistent_or_failed_shap_is_not_published(artifacts):
    _, sample, registry, _ = artifacts
    service = ExplainabilityService()
    service.load(registry, RUN_ID, "model", 1, FEATURE_COLUMNS)
    frame = pd.DataFrame([sample], columns=pd.Index(FEATURE_COLUMNS))
    assert service.explain(frame, -1).status == "unavailable"
    service.explainer = Mock(side_effect=RuntimeError("internal"))
    assert service.explain(frame, 0.5).status == "unavailable"
