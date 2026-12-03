import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.inference import FEATURE_COLUMNS
from app.main import create_app
from app.model_card import load_model_card


def card_document():
    return {
        "schema_version": 1,
        "model_name": "model",
        "training_run_id": "train",
        "dataset_sha256": "hash",
        "created_at": "2026-12-03T12:00:00+00:00",
        "responsible": "Equipe acadêmica",
        "purpose": "Viabilidade técnica",
        "intended_users": "Estudantes",
        "out_of_scope": ["Uso clínico"],
        "data_source": "Dataset educacional",
        "data_provenance": "Transformações não estabelecidas",
        "limitations": ["Sem validade clínica"],
        "unevaluated": ["Calibração"],
        "training": {
            "algorithm": "XGBClassifier",
            "pipeline_steps": ["classifier"],
            "parameters": {"max_depth": 3},
            "total_rows": 100,
            "train_rows": 80,
            "test_rows": 20,
            "test_size": 0.2,
            "random_state": 42,
            "feature_columns": list(FEATURE_COLUMNS),
            "target": "diabetes",
            "class_labels": {"0": "Sem diabetes", "1": "Diabetes"},
        },
    }


def registry_for(document, tmp_path):
    path = tmp_path / "model_card.json"
    path.write_text(json.dumps(document), encoding="utf8")
    registry = Mock()
    registry.get_model_version.return_value = SimpleNamespace(run_id="train")
    registry.get_run.return_value = SimpleNamespace(
        info=SimpleNamespace(status="FINISHED"),
        data=SimpleNamespace(tags={"dataset_sha256": "hash"}),
    )
    registry.download_artifacts.return_value = str(path)
    registry.list_artifacts.return_value = [
        SimpleNamespace(path="metadata/model_card.json")
    ]
    return registry


def test_missing_card_does_not_attempt_download(tmp_path):
    registry = registry_for(card_document(), tmp_path)
    registry.list_artifacts.return_value = []
    with pytest.raises(ValueError, match="não possui cartão"):
        load_model_card(registry, "model", 1, FEATURE_COLUMNS)
    registry.download_artifacts.assert_not_called()


def test_card_can_be_served_without_evaluation_or_explainer(tmp_path):
    document = card_document()
    registry = registry_for(document, tmp_path)
    card = load_model_card(registry, "model", 1, FEATURE_COLUMNS)
    app = create_app(Settings(mlflow_model_name="model", mlflow_model_version=1))
    app.state.model_service.model = object()
    app.state.model_service.model_version = 1
    app.state.model_service.model_card = card
    response = TestClient(app).get("/api/model/report")
    assert response.status_code == 200
    assert response.json()["model_card"]["out_of_scope"] == ["Uso clínico"]
    assert response.json()["evaluation"] is None


@pytest.mark.parametrize(
    "changes",
    [
        {"model_name": "other"},
        {"training_run_id": "other"},
        {"dataset_sha256": "other"},
    ],
)
def test_rejects_card_for_another_training(changes, tmp_path):
    document = {**card_document(), **changes}
    with pytest.raises(ValueError):
        load_model_card(registry_for(document, tmp_path), "model", 1, FEATURE_COLUMNS)


def test_old_model_returns_explicitly_missing_documentation():
    app = create_app(Settings(mlflow_model_name="model", mlflow_model_version=1))
    app.state.model_service.model = object()
    app.state.model_service.model_version = 1
    response = TestClient(app).get("/api/model/report")
    assert response.json()["model_card"] is None
    assert response.json()["evaluation"] is None
