from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class FiniteModel(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)


class FeatureContribution(FiniteModel):
    name: str
    value: float
    contribution: float


class Explanation(FiniteModel):
    status: Literal["available", "unavailable"] = "unavailable"
    evaluation_run_id: str | None = None
    output_scale: Literal["probability_class_1"] = "probability_class_1"
    base_value: float | None = Field(default=None, ge=0, le=1)
    features: list[FeatureContribution] = Field(default_factory=list)


class FeatureImportance(FiniteModel):
    feature: str
    mean_abs_shap: float = Field(ge=0)


class GlobalReport(FiniteModel):
    schema_version: Literal[1]
    model_name: str
    model_version: int = Field(gt=0)
    training_run_id: str
    evaluation_run_id: str
    dataset_sha256: str
    output_scale: Literal["probability_class_1"]
    metrics: dict[str, float]
    feature_importance: list[FeatureImportance]
    test_rows: int = Field(gt=0)
    explained_rows: int = Field(gt=0)
    limitations: list[str]
    explanation_method: dict[str, str | int] | None = None
