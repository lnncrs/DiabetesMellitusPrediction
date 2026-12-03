from fastapi import status
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_liveness_health_response() -> None:
    app = create_app(Settings(service_name="Test Service", environment="test"))
    client = TestClient(app)

    response = client.get("/api/health/live")

    assert response.status_code == status.HTTP_200_OK
    assert response.json() == {
        "status": "ok",
        "serviceName": "Test Service",
        "version": "0.1.0",
        "environment": "test",
        "checks": {},
    }


def test_readiness_health_response() -> None:
    app = create_app(Settings(service_name="Test Service", environment="test"))
    client = TestClient(app)

    response = client.get("/api/health/ready")

    assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert response.json()["status"] == "not_ready"
    assert response.json()["checks"] == {"model": "unavailable"}


def test_mlflow_down_does_not_hide_loaded_model(monkeypatch):
    from unittest.mock import Mock

    import requests

    monkeypatch.setattr(
        "app.api.routes.health.requests.get",
        Mock(side_effect=requests.Timeout("internal-host")),
    )
    app = create_app(Settings())
    app.state.model_service.model = object()
    app.state.model_service.model_version = 1
    response = TestClient(app).get("/api/health/status")
    assert response.status_code == 200
    assert response.json()["api"] == "connected"
    assert response.json()["mlflow"] == "unavailable"
    assert response.json()["model"] == "ready"
    assert "internal-host" not in response.text


def test_mlflow_up_does_not_imply_model_ready(monkeypatch):
    from unittest.mock import Mock

    probe = Mock(return_value=Mock(status_code=200))
    monkeypatch.setattr("app.api.routes.health.requests.get", probe)
    response = TestClient(create_app(Settings())).get("/api/health/status")
    assert response.json()["mlflow"] == "connected"
    assert response.json()["model"] == "unavailable"
    assert probe.call_args.kwargs["timeout"] == (0.5, 1)
    assert probe.call_args.kwargs["allow_redirects"] is False
