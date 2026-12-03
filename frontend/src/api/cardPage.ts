import {
  parseModelOverview,
  type ModelOverview,
  type PredictionOutput,
} from './prediction'

export type CardSelection = {
  model: string
  version: number
  evaluation?: string
}
export type ModelPlot = {
  id: string
  group: 'training' | 'evaluation' | 'explainability'
  title: string
  description: string
  available: boolean
}
export type CardPage = ModelOverview & {
  training_run_id: string
  evaluation_run_id: string | null
  plots: ModelPlot[]
}

export function selectionFromQuery(search: string): CardSelection {
  const params = new URLSearchParams(search)
  const model = params.get('model') ?? ''
  const rawVersion = params.get('version') ?? ''
  const version = Number(rawVersion)
  const evaluation = params.get('evaluation') ?? undefined
  if (
    !/^[A-Za-z0-9_.-]+$/.test(model) ||
    !/^[1-9]\d*$/.test(rawVersion) ||
    !Number.isSafeInteger(version) ||
    (evaluation !== undefined && !/^[a-f0-9]{32}$/.test(evaluation))
  )
    throw new Error(
      'Endereço do cartão inválido. Abra o cartão pelo link de um resultado.',
    )
  return { model, version, evaluation }
}

export function modelCardHref(prediction: PredictionOutput): string {
  const params = new URLSearchParams({
    model: prediction.model_name,
    version: String(prediction.model_version),
  })
  if (prediction.explanation.status === 'available')
    params.set('evaluation', prediction.explanation.evaluation_run_id)
  return `/model-card?${params}`
}

export function cardApiPath(selection: CardSelection): string {
  return `/api/models/${encodeURIComponent(selection.model)}/versions/${selection.version}`
}

export function plotUrl(selection: CardSelection, id: string): string {
  const query = selection.evaluation
    ? `?evaluation_run_id=${encodeURIComponent(selection.evaluation)}`
    : ''
  return `${cardApiPath(selection)}/plots/${encodeURIComponent(id)}${query}`
}

export async function fetchCardPage(
  selection: CardSelection,
  signal: AbortSignal,
): Promise<CardPage> {
  const query = selection.evaluation
    ? `?evaluation_run_id=${encodeURIComponent(selection.evaluation)}`
    : ''
  const response = await fetch(`${cardApiPath(selection)}/card${query}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
  })
  if (!response.ok) {
    if (response.status === 409)
      throw new Error(
        'A avaliação não corresponde à versão solicitada ou seus metadados são incompatíveis.',
      )
    if (response.status === 404)
      throw new Error('Modelo, versão ou avaliação não encontrados.')
    throw new Error('Não foi possível consultar o MLflow. Tente novamente.')
  }
  const value: unknown = await response.json()
  if (!value || typeof value !== 'object') throw new Error('Cartão inválido.')
  const page = value as Record<string, unknown>
  const overview = parseModelOverview(value, {
    model_name: selection.model,
    model_version: selection.version,
    explanation: { status: 'unavailable' },
  })
  if (
    typeof page.training_run_id !== 'string' ||
    page.evaluation_run_id !== (selection.evaluation ?? null) ||
    (overview.model_card &&
      overview.model_card.training_run_id !== page.training_run_id) ||
    (overview.evaluation &&
      (overview.evaluation.training_run_id !== page.training_run_id ||
        overview.evaluation.evaluation_run_id !== selection.evaluation)) ||
    (selection.evaluation && !overview.evaluation) ||
    !Array.isArray(page.plots) ||
    page.plots.length > 30 ||
    !page.plots.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        /^[a-z-]+$/.test(item.id) &&
        ['training', 'evaluation', 'explainability'].includes(item.group) &&
        typeof item.title === 'string' &&
        typeof item.description === 'string' &&
        typeof item.available === 'boolean',
    ) ||
    new Set(page.plots.map((item) => item.id)).size !== page.plots.length
  )
    throw new Error(
      'Cartão ou gráficos incompatíveis com o endereço solicitado.',
    )
  return {
    ...overview,
    training_run_id: page.training_run_id,
    evaluation_run_id: page.evaluation_run_id as string | null,
    plots: page.plots as ModelPlot[],
  }
}
