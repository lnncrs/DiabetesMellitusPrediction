from datetime import datetime
from typing import Literal

from pydantic import Field

from app.schemas.explanation import FiniteModel, GlobalReport


class TrainingDetails(FiniteModel):
    algorithm: str
    pipeline_steps: list[str]
    parameters: dict[str, str | int | float | bool]
    total_rows: int = Field(gt=0)
    train_rows: int = Field(gt=0)
    test_rows: int = Field(gt=0)
    test_size: float = Field(gt=0, lt=1)
    random_state: int
    feature_columns: list[str]
    target: str
    class_labels: dict[str, str]


class ModelCard(FiniteModel):
    schema_version: Literal[1]
    model_name: str
    training_run_id: str
    dataset_sha256: str
    created_at: datetime
    responsible: str
    purpose: str
    intended_users: str
    out_of_scope: list[str]
    data_source: str
    data_provenance: str
    limitations: list[str]
    unevaluated: list[str]
    training: TrainingDetails


class ModelOverview(FiniteModel):
    model_name: str
    model_version: int
    model_card: ModelCard | None = None
    evaluation: GlobalReport | None = None


class ModelPlot(FiniteModel):
    id: str
    group: Literal["training", "evaluation", "explainability"]
    title: str
    description: str
    available: bool


class ModelCardPage(ModelOverview):
    training_run_id: str
    evaluation_run_id: str | None
    plots: list[ModelPlot]
