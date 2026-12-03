export type HealthResponse = {
  status: string
  serviceName?: string
  version?: string
  environment?: string
}

export async function fetchHealth(
  signal?: AbortSignal,
): Promise<HealthResponse> {
  const timeout = AbortSignal.timeout(5000)
  const response = await fetch('/api/health/live', {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })

  if (!response.ok) {
    throw new Error('Health request failed')
  }

  return response.json() as Promise<HealthResponse>
}

export type Availability = {
  api: 'connected'
  mlflow: 'connected' | 'unavailable'
  model: 'ready' | 'unavailable'
}

export async function fetchAvailability(
  signal: AbortSignal,
): Promise<Availability> {
  const response = await fetch('/api/health/status', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  })
  if (!response.ok) throw new Error('Status indisponível')
  const value: unknown = await response.json()
  if (
    !value ||
    typeof value !== 'object' ||
    !('api' in value) ||
    value.api !== 'connected' ||
    !('mlflow' in value) ||
    !['connected', 'unavailable'].includes(value.mlflow as string) ||
    !('model' in value) ||
    !['ready', 'unavailable'].includes(value.model as string)
  )
    throw new Error('Status inválido')
  return value as Availability
}
