import logging
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Annotated

import mlflow
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi import Path as PathParam
from mlflow import MlflowClient
from mlflow.exceptions import MlflowException

from app.card_page import PLOTS, load_page
from app.core.config import Settings
from app.dependencies import get_settings
from app.inference import FEATURE_COLUMNS
from app.schemas.model_card import ModelCardPage

router = APIRouter(prefix="/models", tags=["model-card"])
ModelName = Annotated[str, PathParam(pattern=r"^[A-Za-z0-9_.-]+$")]
ModelVersion = Annotated[int, PathParam(gt=0)]
Evaluation = Annotated[str | None, Query(pattern=r"^[a-f0-9]{32}$")]


def get_registry(settings: Annotated[Settings, Depends(get_settings)]) -> MlflowClient:
    # O proxy mlflow-artifacts:/ da versão 2.16 consulta a URI global,
    # mesmo quando o cliente recebe tracking_uri explicitamente.
    mlflow.set_tracking_uri(str(settings.mlflow_tracking_uri))
    return MlflowClient(tracking_uri=str(settings.mlflow_tracking_uri))


def snapshot(
    client: MlflowClient, name: str, version: int, evaluation: str | None
) -> ModelCardPage:
    try:
        return load_page(client, name, version, evaluation, FEATURE_COLUMNS)
    except MlflowException as exc:
        logging.getLogger(__name__).warning(
            "Registro ou artefatos indisponíveis.", exc_info=True
        )
        code = 404 if exc.error_code == "RESOURCE_DOES_NOT_EXIST" else 503
        raise HTTPException(
            status_code=code, detail="Registro ou artefatos indisponíveis."
        ) from exc
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(
            status_code=409,
            detail="Metadados incompatíveis com a versão ou avaliação solicitada.",
        ) from exc
    except Exception as exc:
        logging.getLogger(__name__).exception("Falha ao consultar cartão histórico.")
        raise HTTPException(
            status_code=503, detail="Não foi possível consultar o cartão no MLflow."
        ) from exc


@router.get("/{model_name}/versions/{model_version}/card", response_model=ModelCardPage)
def card_page(
    model_name: ModelName,
    model_version: ModelVersion,
    client: Annotated[MlflowClient, Depends(get_registry)],
    evaluation_run_id: Evaluation = None,
) -> ModelCardPage:
    return snapshot(client, model_name, model_version, evaluation_run_id)


@router.get("/{model_name}/versions/{model_version}/plots/{plot_id}")
def plot(
    model_name: ModelName,
    model_version: ModelVersion,
    plot_id: str,
    client: Annotated[MlflowClient, Depends(get_registry)],
    evaluation_run_id: Evaluation = None,
) -> Response:
    if plot_id not in PLOTS:
        raise HTTPException(status_code=404, detail="Gráfico não autorizado.")
    page = snapshot(client, model_name, model_version, evaluation_run_id)
    if not next(item for item in page.plots if item.id == plot_id).available:
        raise HTTPException(
            status_code=404, detail="Gráfico não registrado nesta versão."
        )
    group, artifact, _, _ = PLOTS[plot_id]
    run_id = page.training_run_id if group == "training" else page.evaluation_run_id
    assert run_id is not None
    try:
        with TemporaryDirectory() as directory:
            path = Path(client.download_artifacts(run_id, artifact, directory))
            if path.stat().st_size > 25 * 1024 * 1024:
                raise ValueError("Imagem acima do limite.")
            content = path.read_bytes()
            if not content.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Formato de imagem incompatível.")
        return Response(
            content=content,
            media_type="image/png",
            headers={
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, max-age=300",
            },
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("Falha ao obter gráfico registrado.")
        raise HTTPException(
            status_code=503, detail="Gráfico temporariamente indisponível."
        ) from exc
