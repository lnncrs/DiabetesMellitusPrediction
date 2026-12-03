"""Consulta histórica de documentação e imagens, sem desserializar modelos."""

import json
from pathlib import Path
from typing import Literal

from mlflow import MlflowClient

from app.model_card import load_model_card
from app.schemas.explanation import GlobalReport
from app.schemas.model_card import ModelCardPage, ModelPlot

# IDs públicos são mapeados a caminhos fixos; nunca recebemos caminhos de arquivos.
PLOTS: dict[
    str, tuple[Literal["training", "evaluation", "explainability"], str, str, str]
] = {
    "train-confusion": (
        "training",
        "plots/confusion_matrix.png",
        "Matriz de confusão do treinamento",
        "Avaliação no conjunto de teste feita pelo notebook de treinamento. Compara rótulos reais e previstos; erros fora da diagonal são classificações incorretas.",
    ),
    "train-importance": (
        "training",
        "plots/feature_importance.png",
        "Importância nativa do XGBoost",
        "Importância interna das variáveis no classificador. Não é uma medida SHAP nem indica causalidade ou direção do efeito.",
    ),
    "train-fit-confusion": (
        "training",
        "training_confusion_matrix.png",
        "Matriz de confusão no conjunto de treino",
        "Registrada pelo autolog durante o ajuste. Resultados no treino podem ser mais otimistas que no teste.",
    ),
    "train-fit-roc": (
        "training",
        "training_roc_curve.png",
        "Curva ROC no conjunto de treino",
        "Relação entre verdadeiros e falsos positivos em diferentes limiares, calculada no treino pelo autolog.",
    ),
    "train-fit-pr": (
        "training",
        "training_precision_recall_curve.png",
        "Precisão e revocação no conjunto de treino",
        "Mostra a relação entre precisão e revocação em diferentes limiares no conjunto usado para ajustar o modelo.",
    ),
    "eval-confusion": (
        "evaluation",
        "confusion_matrix.png",
        "Matriz de confusão da avaliação",
        "Compara classes reais e previstas no conjunto de teste recuperado pelo notebook 04.",
    ),
    "eval-roc": (
        "evaluation",
        "roc_curve_plot.png",
        "Curva ROC da avaliação",
        "Mostra a relação entre verdadeiros e falsos positivos para diferentes limiares no teste.",
    ),
    "eval-pr": (
        "evaluation",
        "precision_recall_curve_plot.png",
        "Precisão e revocação da avaliação",
        "Compara precisão e revocação no teste. Complementa a ROC, especialmente quando as classes têm frequências diferentes.",
    ),
    "eval-lift": (
        "evaluation",
        "lift_curve_plot.png",
        "Curva de lift",
        "Compara a concentração de positivos ao ordenar exemplos pela saída do modelo com uma seleção aleatória. Não estabelece utilidade clínica.",
    ),
    "shap-summary": (
        "explainability",
        "plots/shap_summary.png",
        "Distribuição das contribuições SHAP",
        "Cada ponto representa um exemplo da amostra de teste. A posição mostra contribuição para a probabilidade da classe 1; a cor representa o valor do atributo. Não descreve exclusivamente a consulta que abriu esta página.",
    ),
    "shap-importance": (
        "explainability",
        "plots/shap_importance.png",
        "Importância global SHAP",
        "Magnitude média das contribuições na amostra explicada. A tabela de importância global apresenta esses valores em pontos percentuais. Não indica direção nem causalidade.",
    ),
    "shap-example": (
        "explainability",
        "plots/individual_waterfall.png",
        "Exemplo individual do notebook",
        "Decomposição SHAP de um exemplo escolhido no notebook 04. Este exemplo não é a consulta atual do usuário. Contribuições são somadas à referência para reproduzir a saída daquele exemplo.",
    ),
}


def artifact_paths(client: MlflowClient, run_id: str) -> set[str]:
    return {
        item.path
        for directory in ("", "plots", "metadata", "reports")
        for item in client.list_artifacts(run_id, directory)
        if not item.is_dir
    }


def load_page(
    client: MlflowClient,
    model_name: str,
    model_version: int,
    evaluation_run_id: str | None,
    features: tuple[str, ...],
) -> ModelCardPage:
    registered = client.get_model_version(model_name, str(model_version))
    training_id = registered.run_id
    if not training_id:
        raise ValueError("Modelo sem execução de treinamento.")
    training = client.get_run(training_id)
    if training.info.status != "FINISHED":
        raise ValueError("Treinamento não concluído.")
    train_paths = artifact_paths(client, training_id)
    card = None
    if "metadata/model_card.json" in train_paths:
        card = load_model_card(client, model_name, model_version, features)
    # A página aceita versões antigas, mas exige o contrato NIDDK registrado.
    if "metadata/input_contract.json" not in train_paths:
        raise ValueError("Contrato de entradas não registrado.")
    contract = json.loads(
        Path(
            client.download_artifacts(training_id, "metadata/input_contract.json")
        ).read_text(encoding="utf-8")
    )
    if [item["name"] for item in contract["columns"]] != list(features):
        raise ValueError("Contrato de entradas incompatível.")
    evaluation = None
    eval_paths: set[str] = set()
    if evaluation_run_id:
        run = client.get_run(evaluation_run_id)
        if run.info.status != "FINISHED":
            raise ValueError("Avaliação não concluída.")
        eval_paths = artifact_paths(client, evaluation_run_id)
        if "reports/global_report.json" not in eval_paths:
            raise ValueError("Relatório de avaliação não registrado.")
        evaluation = GlobalReport.model_validate_json(
            Path(
                client.download_artifacts(
                    evaluation_run_id, "reports/global_report.json"
                )
            ).read_text(encoding="utf-8")
        )
        if (
            evaluation.model_name != model_name
            or evaluation.model_version != model_version
            or evaluation.training_run_id != training_id
            or evaluation.evaluation_run_id != evaluation_run_id
            or evaluation.dataset_sha256 != training.data.tags.get("dataset_sha256")
            or evaluation.explained_rows > evaluation.test_rows
            or len(evaluation.feature_importance) != len(features)
            or {item.feature for item in evaluation.feature_importance} != set(features)
        ):
            raise ValueError("A avaliação não corresponde à versão solicitada.")
    return ModelCardPage(
        model_name=model_name,
        model_version=model_version,
        model_card=card,
        evaluation=evaluation,
        training_run_id=training_id,
        evaluation_run_id=evaluation_run_id,
        plots=[
            ModelPlot(
                id=key,
                group=group,
                title=title,
                description=description,
                available=path in (train_paths if group == "training" else eval_paths),
            )
            for key, (group, path, title, description) in PLOTS.items()
        ],
    )
