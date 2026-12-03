import { parseModelCard, type ModelCard } from './modelCard'
export type PredictionInput = {
  gestacoes: number
  glicose_plasmatica: number
  pressao_arterial_diastolica: number
  espessura_triceps: number
  insulina_serica: number
  imc: number
  indice_hereditariedade_diabetes: number
  idade: number
}

export type PredictionOutput = {
  predicted_class: 0 | 1
  probability_diabetes: number
  model_name: string
  model_version: number
  explanation: Explanation
}

export const featureLabels: Record<keyof PredictionInput, string> = {
  gestacoes: 'Gestações',
  glicose_plasmatica: 'Glicose plasmática',
  pressao_arterial_diastolica: 'Pressão arterial diastólica',
  espessura_triceps: 'Espessura do tríceps',
  insulina_serica: 'Insulina sérica',
  imc: 'IMC',
  indice_hereditariedade_diabetes: 'Índice de hereditariedade de diabetes',
  idade: 'Idade',
}

export type Explanation =
  | { status: 'unavailable' }
  | {
      status: 'available'
      evaluation_run_id: string
      output_scale: 'probability_class_1'
      base_value: number
      features: {
        name: keyof PredictionInput
        value: number
        contribution: number
      }[]
    }

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseExplanation(
  value: unknown,
  probability: number,
  inputs: PredictionInput,
): Explanation {
  const unavailable: Explanation = { status: 'unavailable' }
  if (!value || typeof value !== 'object') return unavailable
  const item = value as Record<string, unknown>
  if (
    item.status !== 'available' ||
    item.output_scale !== 'probability_class_1' ||
    typeof item.evaluation_run_id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(item.evaluation_run_id) ||
    !finite(item.base_value) ||
    item.base_value < 0 ||
    item.base_value > 1 ||
    !Array.isArray(item.features) ||
    item.features.length !== 8
  )
    return unavailable
  const names = new Set<string>()
  let total = item.base_value
  for (const feature of item.features) {
    if (
      !feature ||
      typeof feature !== 'object' ||
      typeof feature.name !== 'string' ||
      !Object.hasOwn(featureLabels, feature.name) ||
      names.has(feature.name) ||
      !finite(feature.value) ||
      !finite(feature.contribution) ||
      feature.value !== inputs[feature.name as keyof PredictionInput]
    )
      return unavailable
    names.add(feature.name)
    total += feature.contribution
  }
  if (Math.abs(total - probability) > 0.00001) return unavailable
  return item as unknown as Explanation
}

export type GlobalReport = {
  schema_version: 1
  model_name: string
  model_version: number
  evaluation_run_id: string
  training_run_id: string
  output_scale: 'probability_class_1'
  metrics: Record<string, number>
  feature_importance: {
    feature: keyof PredictionInput
    mean_abs_shap: number
  }[]
  test_rows: number
  explained_rows: number
  limitations: string[]
  explanation_method?: Record<string, string | number> | null
}

export type ModelOverview = {
  model_name: string
  model_version: number
  model_card: ModelCard | null
  evaluation: GlobalReport | null
}

export function parseModelOverview(
  value: unknown,
  prediction: Pick<
    PredictionOutput,
    'model_name' | 'model_version' | 'explanation'
  >,
): ModelOverview {
  if (!value || typeof value !== 'object')
    throw new Error('Relatório inválido.')
  const overview = value as Record<string, unknown>
  if (
    overview.model_name !== prediction.model_name ||
    overview.model_version !== prediction.model_version
  ) {
    throw new Error('O relatório não corresponde a este resultado.')
  }
  const modelCard =
    overview.model_card == null
      ? null
      : parseModelCard(overview.model_card, prediction.model_name)
  if (overview.evaluation == null)
    return {
      model_name: prediction.model_name,
      model_version: prediction.model_version,
      model_card: modelCard,
      evaluation: null,
    }
  if (typeof overview.evaluation !== 'object')
    throw new Error('Avaliação inválida.')
  const report = overview.evaluation as Record<string, unknown>
  if (
    report.schema_version !== 1 ||
    report.model_name !== prediction.model_name ||
    report.model_version !== prediction.model_version ||
    (prediction.explanation.status === 'available' &&
      report.evaluation_run_id !== prediction.explanation.evaluation_run_id) ||
    typeof report.evaluation_run_id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(report.evaluation_run_id) ||
    (report.explanation_method != null &&
      (typeof report.explanation_method !== 'object' ||
        Array.isArray(report.explanation_method) ||
        !Object.values(report.explanation_method).every(
          (v) => typeof v === 'string' || finite(v),
        ))) ||
    report.output_scale !== 'probability_class_1' ||
    !Number.isInteger(report.test_rows) ||
    (report.test_rows as number) <= 0 ||
    !Number.isInteger(report.explained_rows) ||
    (report.explained_rows as number) <= 0 ||
    (report.explained_rows as number) > (report.test_rows as number) ||
    !report.metrics ||
    typeof report.metrics !== 'object' ||
    Array.isArray(report.metrics) ||
    !Object.values(report.metrics).every(finite) ||
    !Array.isArray(report.limitations) ||
    !report.limitations.every((v) => typeof v === 'string') ||
    !Array.isArray(report.feature_importance) ||
    report.feature_importance.length !== 8 ||
    !report.feature_importance.every(
      (v) =>
        v &&
        typeof v === 'object' &&
        typeof v.feature === 'string' &&
        Object.hasOwn(featureLabels, v.feature) &&
        finite(v.mean_abs_shap) &&
        v.mean_abs_shap >= 0,
    ) ||
    new Set(report.feature_importance.map((v) => v.feature)).size !== 8
  )
    throw new Error(
      'O relatório não corresponde a este resultado ou contém dados inválidos.',
    )
  if (modelCard && report.training_run_id !== modelCard.training_run_id)
    throw new Error('Avaliação e cartão não correspondem ao mesmo treinamento.')
  return {
    model_name: prediction.model_name,
    model_version: prediction.model_version,
    model_card: modelCard,
    evaluation: report as unknown as GlobalReport,
  }
}

export async function fetchPrediction(
  inputs: PredictionInput,
  signal: AbortSignal,
): Promise<PredictionOutput> {
  let response: Response
  try {
    response = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    })
  } catch (error) {
    if (signal.aborted) throw error
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error(
        'A consulta demorou mais que o esperado. Tente novamente.',
        { cause: error },
      )
    }
    throw new Error(
      'Não foi possível conectar à API. Verifique a conexão e tente novamente.',
      { cause: error },
    )
  }
  if (!response.ok) {
    if (response.status === 503)
      throw new Error(
        'O modelo está indisponível. Tente novamente após iniciar a API e carregar o modelo.',
      )
    if (response.status === 422)
      throw new Error(
        'Os dados não foram aceitos. Confira os campos e tente novamente.',
      )
    throw new Error('Não foi possível concluir a predição. Tente novamente.')
  }
  const result: unknown = await response.json().catch(() => null)
  if (
    !result ||
    typeof result !== 'object' ||
    !('predicted_class' in result) ||
    ![0, 1].includes(result.predicted_class as number) ||
    !('probability_diabetes' in result) ||
    typeof result.probability_diabetes !== 'number' ||
    !Number.isFinite(result.probability_diabetes) ||
    result.probability_diabetes < 0 ||
    result.probability_diabetes > 1 ||
    !('model_name' in result) ||
    typeof result.model_name !== 'string' ||
    !result.model_name ||
    !('model_version' in result) ||
    typeof result.model_version !== 'number' ||
    !Number.isInteger(result.model_version) ||
    result.model_version < 1
  )
    throw new Error('A API retornou um resultado inválido. Tente novamente.')
  const prediction = result as PredictionOutput
  return {
    ...prediction,
    explanation: parseExplanation(
      prediction.explanation,
      prediction.probability_diabetes,
      inputs,
    ),
  }
}
