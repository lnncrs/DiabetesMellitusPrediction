import pytest

from app.core.config import Settings


@pytest.fixture(autouse=True)
def isolate_local_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    """Testes não dependem do .env local nem consultam o MLflow do desenvolvedor."""
    monkeypatch.setitem(Settings.model_config, "env_file", None)
    monkeypatch.setattr("app.inference.load_model_card", lambda *args: None)
    for name in (
        "APP_MLFLOW_TRACKING_URI",
        "APP_MLFLOW_MODEL_NAME",
        "APP_MLFLOW_MODEL_VERSION",
        "APP_MLFLOW_EVALUATION_RUN_ID",
    ):
        monkeypatch.delenv(name, raising=False)
