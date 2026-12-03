"""Documentação do treino, independente da disponibilidade do explicador."""

from pathlib import Path

from mlflow import MlflowClient

from app.schemas.model_card import ModelCard


def load_model_card(
    client: MlflowClient,
    model_name: str,
    model_version: int,
    features: tuple[str, ...],
) -> ModelCard:
    registered = client.get_model_version(model_name, str(model_version))
    if not registered.run_id:
        raise ValueError("Modelo sem execução de treinamento.")
    run = client.get_run(registered.run_id)
    artifacts = client.list_artifacts(registered.run_id, "metadata")
    if not any(item.path == "metadata/model_card.json" for item in artifacts):
        raise ValueError("Esta versão não possui cartão do modelo registrado.")
    card = ModelCard.model_validate_json(
        Path(
            client.download_artifacts(registered.run_id, "metadata/model_card.json")
        ).read_text(encoding="utf-8")
    )
    if (
        run.info.status != "FINISHED"
        or card.model_name != model_name
        or card.training_run_id != registered.run_id
        or card.dataset_sha256 != run.data.tags.get("dataset_sha256")
        or card.training.feature_columns != list(features)
        or card.training.train_rows + card.training.test_rows
        != card.training.total_rows
        or card.training.class_labels != {"0": "Sem diabetes", "1": "Diabetes"}
    ):
        raise ValueError("Cartão incompatível com a versão do modelo.")
    return card
