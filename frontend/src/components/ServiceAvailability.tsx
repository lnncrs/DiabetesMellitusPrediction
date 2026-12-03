import { useEffect, useState } from 'react'
import { fetchAvailability, type Availability } from '../api/health'

export function ServiceAvailability() {
  const [state, setState] = useState<Availability | 'checking' | 'offline'>(
    'checking',
  )
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function check() {
      try {
        const result = await fetchAvailability(controller.signal)
        if (!controller.signal.aborted) setState(result)
      } catch {
        if (!controller.signal.aborted) setState('offline')
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(check, 30000)
      }
    }
    void check()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [refresh])
  const checking = state === 'checking'
  const offline = state === 'offline'
  const indicators = [
    {
      name: 'API',
      good: !checking && !offline,
      text: checking
        ? 'Verificando…'
        : offline
          ? 'Sem resposta válida'
          : 'Conectada',
    },
    {
      name: 'MLflow',
      good: typeof state === 'object' && state.mlflow === 'connected',
      text: checking
        ? 'Verificando…'
        : offline
          ? 'Não foi possível verificar'
          : state.mlflow === 'connected'
            ? 'Acessível'
            : 'Indisponível',
    },
    {
      name: 'Modelo',
      good: typeof state === 'object' && state.model === 'ready',
      text: checking
        ? 'Verificando…'
        : offline
          ? 'Não foi possível verificar'
          : state.model === 'ready'
            ? 'Pronto para consulta'
            : 'Indisponível',
    },
  ]
  return (
    <section
      className="availability-panel"
      aria-label="Disponibilidade dos serviços"
    >
      <div role="status" aria-live="polite" aria-atomic="true">
        <ul className="availability-list">
          {indicators.map((item) => (
            <li
              key={item.name}
              data-state={
                checking || (offline && item.name !== 'API')
                  ? 'unknown'
                  : item.good
                    ? 'online'
                    : 'offline'
              }
            >
              <span className="availability-symbol" aria-hidden="true">
                {checking || (offline && item.name !== 'API')
                  ? '○'
                  : item.good
                    ? '●'
                    : '✕'}
              </span>
              <span>
                <strong>{item.name}</strong>: {item.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <button
        className="secondary-button"
        type="button"
        disabled={checking}
        onClick={() => {
          setState('checking')
          setRefresh((v) => v + 1)
        }}
      >
        Atualizar status
      </button>
      <p>
        O modelo carregado pode continuar disponível quando o MLflow está fora
        do ar. Verificação automática a cada 30 segundos.
      </p>
    </section>
  )
}
