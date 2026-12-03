import { useEffect, useState } from 'react'
import {
  fetchCardPage,
  plotUrl,
  selectionFromQuery,
  type CardPage,
  type CardSelection,
  type ModelPlot,
} from '../api/cardPage'
import { ModelCardContent } from '../components/ModelCardContent'

function PlotFigure({
  plot,
  selection,
}: {
  plot: ModelPlot
  selection: CardSelection
}) {
  const [failed, setFailed] = useState(false)
  return (
    <figure className="model-plot">
      <h3>{plot.title}</h3>
      {plot.available && !failed ? (
        <img
          src={plotUrl(selection, plot.id)}
          alt={plot.title}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <p role={failed ? 'status' : undefined}>
          {failed
            ? 'Não foi possível carregar esta imagem. Atualize a página para tentar novamente.'
            : 'Gráfico não registrado nesta versão ou avaliação.'}
        </p>
      )}
      <figcaption>{plot.description}</figcaption>
    </figure>
  )
}

export function ModelCardPage() {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'success'; page: CardPage; selection: CardSelection }
  >({ status: 'loading' })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const selection = selectionFromQuery(window.location.search)
        const page = await fetchCardPage(selection, controller.signal)
        if (!controller.signal.aborted)
          setState({ status: 'success', page, selection })
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Não foi possível carregar o cartão.',
          })
      }
    }
    void load()
    return () => controller.abort()
  }, [retry])
  return (
    <main className="model-card-page">
      <h1>
        Cartão do modelo
        {state.status === 'success'
          ? ` · versão ${state.page.model_version}`
          : ''}
      </h1>
      <p>
        Documentação e gráficos da versão identificada neste endereço. Esta
        página não contém os dados da sua consulta.
      </p>
      {state.status === 'loading' && (
        <p role="status">Carregando cartão e catálogo de gráficos…</p>
      )}
      {state.status === 'error' && (
        <>
          <p role="alert">{state.message}</p>
          <button
            className="secondary-button"
            onClick={() => {
              setState({ status: 'loading' })
              setRetry((v) => v + 1)
            }}
          >
            Tentar novamente
          </button>
        </>
      )}
      {state.status === 'success' && (
        <>
          <p>
            <strong>{state.page.model_name}</strong>
          </p>
          <p className="card-source">
            Execução de treinamento: {state.page.training_run_id}
            <br />
            Avaliação:{' '}
            {state.page.evaluation_run_id ?? 'Não selecionada neste endereço.'}
          </p>
          <p className="educational-note">
            Demonstração acadêmica. Não se destina a diagnóstico ou decisões
            clínicas.
          </p>
          <ModelCardContent overview={state.page} />
          <h2>Gráficos registrados</h2>
          <p>
            As imagens reproduzem os artefatos registrados no MLflow. Descrições
            acompanham cada gráfico; os valores de importância SHAP e as
            métricas estão apresentados em texto acima. Nem todos os artefatos
            possuem dados tabulares equivalentes registrados.
          </p>
          {(
            [
              { group: 'training', title: 'Treinamento' },
              { group: 'evaluation', title: 'Avaliação no teste' },
              {
                group: 'explainability',
                title: 'Explicabilidade e exemplo do notebook',
              },
            ] as const
          ).map(({ group, title }) => (
            <section key={group} aria-label={`Gráficos de ${title}`}>
              <h2>{title}</h2>
              <div className="model-plot-grid">
                {state.page.plots
                  .filter((plot) => plot.group === group)
                  .map((plot) => (
                    <PlotFigure
                      key={plot.id}
                      plot={plot}
                      selection={state.selection}
                    />
                  ))}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
