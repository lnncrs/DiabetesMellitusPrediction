from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class HealthResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: Literal["ok", "not_ready"]
    service_name: str = Field(serialization_alias="serviceName")
    version: str
    environment: str
    checks: dict[str, str] = Field(default_factory=dict)


class AvailabilityResponse(BaseModel):
    api: Literal["connected"] = "connected"
    mlflow: Literal["connected", "unavailable"]
    model: Literal["ready", "unavailable"]
    model_name: str | None
    model_version: int | None
    checked_at: datetime
