import {
  featureLabels,
  type ModelOverview,
  type PredictionInput,
} from '../api/prediction'
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const metrics: Record<string, string> = {
  accuracy_score: 'Acurácia',
  precision_score: 'Precisão',
  recall_score: 'Revocação',
  f1_score: 'F1',
  roc_auc: 'ROC-AUC',
  log_loss: 'Log loss',
}
export function ModelCardContent({ overview }: { overview: ModelOverview }) {
  const card = overview.model_card
  const evaluation = overview.evaluation
  return (
    <div className="model-card-document">
      {!card ? (
        <p>Documentação do treinamento não informada nesta versão.</p>
      ) : (
        <>
          <h2>Identificação</h2>
          <p>Responsáveis: {card.responsible}</p>
          <p>
            Treinamento:{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(card.created_at))}
          </p>
          <h2>Objetivo e uso pretendido</h2>
          <p>{card.purpose}</p>
          <p>Público: {card.intended_users}</p>
          <h2>Fora do escopo</h2>
          <ul>
            {card.out_of_scope.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
          <h2>Arquitetura e treinamento</h2>
          <p>
            Algoritmo: {card.training.algorithm}. Etapas:{' '}
            {card.training.pipeline_steps.join(', ')}.
          </p>
          <p>
            {card.training.total_rows} registros: {card.training.train_rows}{' '}
            para treino e {card.training.test_rows} para teste. Fração de teste:{' '}
            {number.format(card.training.test_size * 100)}%. Semente:{' '}
            {card.training.random_state}.
          </p>
          <dl className="prediction-meta">
            {Object.entries(card.training.parameters).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
          </dl>
          <h2>Dados e proveniência</h2>
          <p>{card.data_provenance}</p>
          <p className="card-source">Fonte: {card.data_source}</p>
          <p>
            Entradas:{' '}
            {card.training.feature_columns
              .map((name) => featureLabels[name as keyof PredictionInput])
              .join(', ')}
            .
          </p>
          <p>
            Alvo: {card.training.target}. Classes:{' '}
            {Object.entries(card.training.class_labels)
              .map(([key, value]) => `${key}: ${value}`)
              .join('; ')}
            .
          </p>
          <h2>Limitações e riscos</h2>
          <ul>
            {card.limitations.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
          <h2>Avaliações não realizadas</h2>
          {card.unevaluated.length ? (
            <ul>
              {card.unevaluated.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
          ) : (
            <p>Não informado.</p>
          )}
        </>
      )}
      <h2>Avaliação</h2>
      {!evaluation ? (
        <p>Avaliação não disponível para esta versão.</p>
      ) : (
        <>
          <p>
            Desempenho em {evaluation.test_rows} registros de teste. Importância
            SHAP calculada em {evaluation.explained_rows} registros.
          </p>
          <dl className="prediction-meta">
            {Object.entries(metrics)
              .filter(([key]) => key in evaluation.metrics)
              .map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{number.format(evaluation.metrics[key])}</dd>
                </div>
              ))}
          </dl>
          <h2>Explicabilidade</h2>
          <p>
            {evaluation.explanation_method?.name ??
              'Método não informado nesta avaliação.'}
          </p>
          <p>
            {evaluation.explanation_method?.reference_dataset ??
              'Referência não informada nesta avaliação.'}
          </p>
          <p>
            Magnitude média das contribuições em pontos percentuais. Não indica
            direção nem substitui a explicação individual.
          </p>
          <ul>
            {[...evaluation.feature_importance]
              .sort((a, b) => b.mean_abs_shap - a.mean_abs_shap)
              .map((item) => (
                <li key={item.feature}>
                  {featureLabels[item.feature]}:{' '}
                  {number.format(item.mean_abs_shap * 100)} p.p.
                </li>
              ))}
          </ul>
          <ul>
            {evaluation.limitations.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
