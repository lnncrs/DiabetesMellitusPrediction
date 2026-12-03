import { featureLabels } from './prediction'

export type ModelCard = {
  schema_version: 1
  model_name: string
  training_run_id: string
  dataset_sha256: string
  created_at: string
  responsible: string
  purpose: string
  intended_users: string
  out_of_scope: string[]
  data_source: string
  data_provenance: string
  limitations: string[]
  unevaluated: string[]
  training: {
    algorithm: string
    pipeline_steps: string[]
    parameters: Record<string, string | number | boolean>
    total_rows: number
    train_rows: number
    test_rows: number
    test_size: number
    random_state: number
    feature_columns: string[]
    target: string
    class_labels: Record<string, string>
  }
}

export function parseModelCard(value: unknown, modelName: string): ModelCard {
  const fail = () => {
    throw new Error('Cartão do modelo inválido ou incompatível.')
  }
  if (!value || typeof value !== 'object') return fail()
  const card = value as Record<string, unknown>
  const strings = [
    'training_run_id',
    'dataset_sha256',
    'created_at',
    'responsible',
    'purpose',
    'intended_users',
    'data_source',
    'data_provenance',
  ]
  const lists = ['out_of_scope', 'limitations', 'unevaluated']
  if (
    card.schema_version !== 1 ||
    card.model_name !== modelName ||
    !strings.every((key) => typeof card[key] === 'string') ||
    !Number.isFinite(Date.parse(card.created_at as string)) ||
    !lists.every(
      (key) =>
        Array.isArray(card[key]) &&
        card[key].every((v) => typeof v === 'string'),
    ) ||
    !card.training ||
    typeof card.training !== 'object'
  )
    return fail()
  const training = card.training as Record<string, unknown>
  if (
    typeof training.algorithm !== 'string' ||
    typeof training.target !== 'string' ||
    !Array.isArray(training.pipeline_steps) ||
    !training.pipeline_steps.every((v) => typeof v === 'string') ||
    !Array.isArray(training.feature_columns) ||
    training.feature_columns.length !== 8 ||
    new Set(training.feature_columns).size !== 8 ||
    !training.feature_columns.every(
      (v) => typeof v === 'string' && Object.hasOwn(featureLabels, v),
    ) ||
    !['total_rows', 'train_rows', 'test_rows'].every(
      (key) => Number.isInteger(training[key]) && (training[key] as number) > 0,
    ) ||
    (training.train_rows as number) + (training.test_rows as number) !==
      training.total_rows ||
    typeof training.test_size !== 'number' ||
    !(training.test_size > 0 && training.test_size < 1) ||
    !Number.isInteger(training.random_state) ||
    !training.class_labels ||
    typeof training.class_labels !== 'object' ||
    Object.values(training.class_labels).some((v) => typeof v !== 'string') ||
    !training.parameters ||
    typeof training.parameters !== 'object' ||
    Array.isArray(training.parameters) ||
    !Object.values(training.parameters).every(
      (v) =>
        typeof v === 'string' ||
        typeof v === 'boolean' ||
        (typeof v === 'number' && Number.isFinite(v)),
    )
  )
    return fail()
  return card as unknown as ModelCard
}
