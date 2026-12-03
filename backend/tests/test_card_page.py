import base64
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from mlflow.exceptions import MlflowException
from mlflow.protos.databricks_pb2 import RESOURCE_DOES_NOT_EXIST
from test_model_card import card_document

from app.api.routes.cards import get_registry
from app.core.config import Settings
from app.inference import FEATURE_COLUMNS
from app.main import create_app

EVALUATION = "e" * 32
BASE = "/api/models/model/versions/2"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT7sAAAAASUVORK5CYII="
)


@pytest.fixture
def registry(tmp_path):
    files = {}
    report = {
        "schema_version": 1,
        "model_name": "model",
        "model_version": 2,
        "training_run_id": "train",
        "evaluation_run_id": EVALUATION,
        "dataset_sha256": "hash",
        "output_scale": "probability_class_1",
        "metrics": {"accuracy_score": 0.9},
        "test_rows": 20,
        "explained_rows": 10,
        "feature_importance": [
            {"feature": name, "mean_abs_shap": 0.01} for name in FEATURE_COLUMNS
        ],
        "limitations": ["Uso educacional"],
    }
    for run, name, data in [
        ("train", "metadata/model_card.json", card_document()),
        (
            "train",
            "metadata/input_contract.json",
            {"columns": [{"name": name} for name in FEATURE_COLUMNS]},
        ),
        (EVALUATION, "reports/global_report.json", report),
        ("train", "plots/confusion_matrix.png", PNG),
        (EVALUATION, "plots/shap_summary.png", PNG),
    ]:
        path = tmp_path / run / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data if isinstance(data, bytes) else json.dumps(data).encode())
        files[run, name] = path
    client = Mock()
    client.get_model_version.return_value = SimpleNamespace(run_id="train")
    client.get_run.return_value = SimpleNamespace(
        info=SimpleNamespace(status="FINISHED"),
        data=SimpleNamespace(tags={"dataset_sha256": "hash"}),
    )
    client.list_artifacts.side_effect = lambda run, directory: [
        SimpleNamespace(path=name, is_dir=False)
        for r, name in files
        if r == run and str(Path(name).parent).replace("\\", "/") == (directory or ".")
    ]
    client.download_artifacts.side_effect = lambda run, name, *args: str(
        files[run, name]
    )
    return client, files


def api(registry):
    app = create_app(Settings())  # Modelo de inferência deliberadamente não carregado.
    app.dependency_overrides[get_registry] = lambda: registry
    return TestClient(app)


def test_historical_card_is_independent_of_loaded_model(registry):
    client, _ = registry
    response = api(client).get(f"{BASE}/card?evaluation_run_id={EVALUATION}")
    assert response.status_code == 200
    page = response.json()
    assert page["model_version"] == 2
    assert page["model_card"]["purpose"] == "Viabilidade técnica"
    assert page["evaluation_run_id"] == EVALUATION
    plots = {p["id"]: p for p in page["plots"]}
    assert plots["shap-summary"]["available"]
    assert not plots["shap-example"]["available"]
    assert "não é a consulta atual" in plots["shap-example"]["description"]


def test_no_evaluation_selection_does_not_choose_latest(registry):
    client, _ = registry
    response = api(client).get(f"{BASE}/card")
    assert response.status_code == 200
    assert response.json()["evaluation"] is None
    assert not any(
        p["available"] for p in response.json()["plots"] if p["group"] != "training"
    )


def test_serves_only_known_png_and_reports_missing_without_download(registry):
    client, _ = registry
    http = api(client)
    response = http.get(f"{BASE}/plots/shap-summary?evaluation_run_id={EVALUATION}")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert response.content == PNG
    client.download_artifacts.reset_mock()
    assert http.get(f"{BASE}/plots/explainer.pkl").status_code == 404
    client.download_artifacts.assert_not_called()
    assert (
        http.get(
            f"{BASE}/plots/shap-example?evaluation_run_id={EVALUATION}"
        ).status_code
        == 404
    )
    assert all(
        call.args[1] != "plots/individual_waterfall.png"
        for call in client.download_artifacts.call_args_list
    )


def test_mismatched_evaluation_cannot_serve_images(registry):
    client, files = registry
    path = files[EVALUATION, "reports/global_report.json"]
    data = json.loads(path.read_text())
    data["model_version"] = 1
    path.write_text(json.dumps(data))
    response = api(client).get(
        f"{BASE}/plots/shap-summary?evaluation_run_id={EVALUATION}"
    )
    assert response.status_code == 409
    assert all(
        call.args[1] != "plots/shap_summary.png"
        for call in client.download_artifacts.call_args_list
    )


def test_old_card_without_documentation_is_explicit(registry):
    client, files = registry
    del files["train", "metadata/model_card.json"]
    response = api(client).get(f"{BASE}/card")
    assert response.status_code == 200
    assert response.json()["model_card"] is None


def test_registry_failure_is_sanitized(registry):
    client, _ = registry
    client.get_model_version.side_effect = MlflowException(
        "secret path", error_code=RESOURCE_DOES_NOT_EXIST
    )
    response = api(client).get(f"{BASE}/card")
    assert response.status_code == 404
    assert "secret" not in response.text


def test_invalid_selection_is_rejected_before_registry_access(registry):
    client, _ = registry
    assert api(client).get(f"{BASE}/card?evaluation_run_id=bad").status_code == 422
    client.get_model_version.assert_not_called()


def test_registry_configures_artifact_proxy_without_inference_startup(monkeypatch):
    setter = Mock()
    factory = Mock()
    monkeypatch.setattr("app.api.routes.cards.mlflow.set_tracking_uri", setter)
    monkeypatch.setattr("app.api.routes.cards.MlflowClient", factory)
    settings = Settings.model_validate({"mlflow_tracking_uri": "http://localhost:5099"})
    get_registry(settings)
    setter.assert_called_once_with("http://localhost:5099/")
    factory.assert_called_once_with(tracking_uri="http://localhost:5099/")
