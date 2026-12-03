import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  fetchPrediction,
  type PredictionInput,
  type PredictionOutput,
} from '../api/prediction'
import { predictionCases } from '../fixtures/predictionCases'
import { PredictionExplanation } from '../components/PredictionExplanation'
import { modelCardHref } from '../api/cardPage'
import { ServiceAvailability } from '../components/ServiceAvailability'
import { FieldAssistance } from '../components/FieldAssistance'
import type { FieldHelp } from '../components/FieldAssistance'
import { useSpeechPlayback } from '../hooks/useSpeechPlayback'

const fields: {
  name: keyof PredictionInput
  label: string
  question: string
  how: string
  help: FieldHelp
  integer: boolean
}[] = [
  {
    name: 'idade',
    label: 'Idade',
    question: 'Qual é a idade da pessoa, em anos completos?',
    how: 'Digite só o número inteiro, sem a palavra anos. Por exemplo: 35.',
    help: {
      what: 'Quantos anos a pessoa tem hoje, contando só os anos completos.',
      where:
        'Documento de identidade ou data de nascimento. Se você só sabe a data de nascimento, subtraia o ano de nascimento do ano atual e, se o aniversário ainda não passou, subtraia mais um.',
      unknown:
        'O modelo foi treinado com adultos: os exemplos do projeto começam aos 21 anos.',
    },
    integer: true,
  },
  {
    name: 'gestacoes',
    label: 'Gestações',
    question: 'Quantas vezes a pessoa já engravidou?',
    how: 'Digite o número inteiro. Se nunca engravidou, digite zero.',
    help: {
      what: 'O total de gestações registradas, incluindo as que não chegaram ao parto.',
      where:
        'Histórico clínico ou cartão de pré-natal. Uma gravidez de gêmeos conta como uma gestação.',
      unknown:
        'Use zero somente se nunca houve gestação. Se não souber ou o campo não se aplicar, não chute: esta demonstração não oferece uma opção para esses casos.',
    },
    integer: true,
  },
  {
    name: 'glicose_plasmatica',
    label: 'Glicose plasmática',
    question:
      'Qual é o valor da glicose no sangue, em miligramas por decilitro?',
    how: 'Digite o número inteiro do exame, sem a unidade. Por exemplo: 110.',
    help: {
      what: 'A quantidade de açúcar (glicose) no plasma do sangue.',
      where:
        'Exame de sangue de glicemia, que mostra o resultado em mg/dL. No dataset Pima, em que este se baseia, a medida foi feita duas horas após um teste de tolerância à glicose.',
      unknown:
        'Sem o exame, a predição perde o sentido. Para testar a tela, selecione um caso de teste.',
    },
    integer: true,
  },
  {
    name: 'pressao_arterial_diastolica',
    label: 'Pressão arterial diastólica',
    question:
      'Qual é a pressão arterial diastólica, a pressão mínima, em milímetros de mercúrio?',
    how: 'Digite só o segundo número da pressão. Por exemplo: se for 120 por 80, digite 80.',
    help: {
      what: 'É o número menor da pressão arterial, medido quando o coração relaxa entre os batimentos.',
      where:
        'Aparelho de pressão ou ficha de consulta. Se o aparelho mostrar 12 por 8, multiplique o 8 por dez: 80.',
      unknown:
        'Se você não mediu, procure uma farmácia ou unidade de saúde. Para testar a tela, selecione um caso de teste.',
    },
    integer: true,
  },
  {
    name: 'espessura_triceps',
    label: 'Espessura do tríceps',
    question: 'Qual é a espessura da dobra de pele do tríceps, em milímetros?',
    how: 'Digite o número inteiro em milímetros. Por exemplo: 25.',
    help: {
      what: 'A espessura da dobra de pele na parte de trás do braço, que ajuda a estimar a gordura corporal.',
      where:
        'É medida por profissional de saúde com um aparelho chamado adipômetro ou plicômetro. Dificilmente se mede em casa.',
      unknown:
        'Se não tiver essa medida, peça a um profissional. Para testar a tela, selecione um caso de teste. O resultado ficará menos confiável.',
    },
    integer: true,
  },
  {
    name: 'insulina_serica',
    label: 'Insulina sérica',
    question:
      'Qual é o valor da insulina no sangue, em microunidades por mililitro?',
    how: 'Digite o número inteiro do exame, sem a unidade. Por exemplo: 80.',
    help: {
      what: 'A quantidade do hormônio insulina presente no sangue.',
      where:
        'Exame de sangue de insulina, pedido por médico. O resultado costuma vir em µU/mL. No dataset Pima, foi medida duas horas após o teste de glicose.',
      unknown:
        'Se você não tem o exame, não chute um valor. Para testar a tela, selecione um caso de teste.',
    },
    integer: true,
  },
  {
    name: 'imc',
    label: 'IMC',
    question: 'Qual é o índice de massa corporal, o IMC?',
    how: 'Digite o número, com vírgula ou ponto para as casas decimais. Por exemplo: 24,2.',
    help: {
      what: 'Um número que relaciona peso e altura. Fórmula: peso em quilos dividido pela altura em metros ao quadrado.',
      where:
        'Aparece em consultas e balanças de bioimpedância. O IMC também pode ser calculado a partir do peso e da altura.',
      unknown:
        'Se não souber o valor, calcule o IMC a partir do peso e da altura. Para testar a tela, selecione um caso de teste.',
    },
    integer: false,
  },
  {
    name: 'indice_hereditariedade_diabetes',
    label: 'Índice de hereditariedade de diabetes',
    question:
      'Qual é o índice de hereditariedade de diabetes, que resume o histórico de diabetes na família?',
    how: 'Digite o número com vírgula ou ponto. Valores comuns ficam entre 0,1 e 1,3. Por exemplo: 0,4.',
    help: {
      what: 'Um número calculado a partir de quantos parentes têm diabetes e do quão próximos são. Quanto maior, mais histórico familiar.',
      where:
        'Não existe em exames: ele foi criado pelos pesquisadores do dataset. Não é uma pergunta de sim ou não.',
      unknown:
        'Quase ninguém sabe calcular este índice. Se a pessoa tem pouco ou nenhum histórico familiar, valores baixos, perto de 0,1 a 0,3, são os mais próximos. Na dúvida, não chute: para testar a tela, selecione um caso de teste.',
    },
    integer: false,
  },
]

type FormValues = Record<keyof PredictionInput, string>
type PredictionState =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; result: PredictionOutput }

function emptyForm(): FormValues {
  return Object.fromEntries(fields.map(({ name }) => [name, ''])) as FormValues
}

export function LandingPage() {
  const [values, setValues] = useState<FormValues>(emptyForm)
  const [state, setState] = useState<PredictionState>({ status: 'idle' })
  const [selectedCase, setSelectedCase] = useState<string | null>(null)
  const { activeTarget, message: speechMessage, speak } = useSpeechPlayback()
  const request = useRef<AbortController | null>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (state.status === 'success' || state.status === 'error')
      resultHeading.current?.focus()
  }, [state.status])

  function clearResult() {
    request.current?.abort()
    request.current = null
    setState({ status: 'idle' })
  }

  function resetForm() {
    clearResult()
    setValues(emptyForm())
    setSelectedCase(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    request.current?.abort()
    const payload = {} as PredictionInput
    for (const field of fields) {
      const value = Number(values[field.name])
      if (
        values[field.name].trim() === '' ||
        !Number.isFinite(value) ||
        value < 0 ||
        (field.integer && !Number.isInteger(value))
      ) {
        setState({
          status: 'error',
          message: `Confira o campo ${field.label}. Informe um número ${field.integer ? 'inteiro ' : ''}maior ou igual a zero.`,
        })
        return
      }
      payload[field.name] = value
    }
    const controller = new AbortController()
    request.current = controller
    setState({ status: 'loading' })
    try {
      const result = await fetchPrediction(payload, controller.signal)
      if (!controller.signal.aborted) setState({ status: 'success', result })
    } catch (error) {
      if (!controller.signal.aborted) {
        setState({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Não foi possível concluir a consulta.',
        })
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return (
    <main className="prediction-page">
      <section className="prediction-intro" aria-labelledby="prediction-title">
        <p className="eyebrow">Projeto acadêmico · UFABC</p>
        <h1 id="prediction-title">Predição de diabetes</h1>
        <p className="educational-note">
          Demonstração educacional. O resultado não constitui diagnóstico
          médico.
        </p>
      </section>

      <ServiceAvailability />
      <div className="prediction-layout">
        <section className="form-panel" aria-labelledby="form-title">
          <div className="panel-heading">
            <span className="step-number" aria-hidden="true">
              01
            </span>
            <h2 id="form-title">Dados para a consulta</h2>
          </div>
          <div
            className="case-picker"
            role="group"
            aria-labelledby="cases-title"
          >
            <h3 id="cases-title">Casos de teste</h3>
            <p>
              Cinco registros de exemplo do dataset NIDDK. Os botões apenas
              preenchem os campos.
            </p>
            <div className="case-buttons">
              {predictionCases.map((item) => (
                <button
                  type="button"
                  key={item.name}
                  aria-pressed={selectedCase === item.name}
                  onClick={() => {
                    clearResult()
                    setValues(
                      Object.fromEntries(
                        Object.entries(item.values).map(([key, value]) => [
                          key,
                          String(
                            key === 'imc' ||
                              key === 'indice_hereditariedade_diabetes'
                              ? Number(value.toFixed(2))
                              : value,
                          ),
                        ]),
                      ) as FormValues,
                    )
                    setSelectedCase(item.name)
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={submit} onReset={resetForm}>
            <fieldset
              disabled={state.status === 'loading'}
              className="fields-grid"
            >
              <legend className="sr-only">
                Oito atributos utilizados pelo modelo. Todos são obrigatórios.
              </legend>
              {fields.map((field) => {
                const question = `${field.question} ${field.how}`
                const input = (
                  <input
                    id={field.name}
                    name={field.name}
                    type="number"
                    inputMode={field.integer ? 'numeric' : 'decimal'}
                    min="0"
                    step={field.integer ? '1' : 'any'}
                    required
                    value={values[field.name]}
                    aria-describedby={`${field.name}-question`}
                    onChange={(event) => {
                      clearResult()
                      setValues((previous) => ({
                        ...previous,
                        [field.name]: event.target.value,
                      }))
                      setSelectedCase(null)
                    }}
                  />
                )

                return (
                  <div className="form-field" key={field.name}>
                    <label htmlFor={field.name}>{field.label}</label>
                    <FieldAssistance
                      id={field.name}
                      label={field.label}
                      question={question}
                      input={input}
                      help={field.help}
                      activeTarget={activeTarget}
                      speak={speak}
                    />
                  </div>
                )
              })}
            </fieldset>
            {speechMessage && (
              <p className="sr-only" aria-live="polite" aria-atomic="true">
                {speechMessage}
              </p>
            )}
            <div className="form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={state.status === 'loading'}
              >
                {state.status === 'loading'
                  ? 'Consultando…'
                  : 'Consultar modelo'}
              </button>
              <button type="reset" className="secondary-button">
                Limpar formulário
              </button>
            </div>
          </form>
        </section>

        <section
          className="result-panel"
          aria-labelledby="result-title"
          aria-busy={state.status === 'loading'}
        >
          <div className="panel-heading">
            <span className="step-number" aria-hidden="true">
              02
            </span>
            <h2 id="result-title" ref={resultHeading} tabIndex={-1}>
              Resultado da predição
            </h2>
          </div>
          <div aria-live="polite" aria-atomic="true">
            {state.status === 'idle' && (
              <div className="empty-result">
                <span className="result-symbol" aria-hidden="true">
                  ◇
                </span>
                <h3>Aguardando consulta</h3>
                <p>O resultado aparecerá aqui após o envio do formulário.</p>
              </div>
            )}
            {state.status === 'loading' && (
              <p role="status" className="result-message">
                Consultando o modelo. Aguarde…
              </p>
            )}
            {state.status === 'error' && (
              <div role="alert" className="prediction-error">
                <h3>Consulta não concluída</h3>
                <p>{state.message}</p>
              </div>
            )}
            {state.status === 'success' && (
              <div className="prediction-result">
                <p className="result-label">
                  Probabilidade estimada para a classe 1
                </p>
                <p className="probability">
                  {new Intl.NumberFormat('pt-BR', {
                    style: 'percent',
                    maximumFractionDigits: 1,
                  }).format(state.result.probability_diabetes)}
                </p>
                <p className="class-result">
                  Classe {state.result.predicted_class} ·{' '}
                  {state.result.predicted_class === 1
                    ? 'Diabetes'
                    : 'Sem diabetes'}
                </p>
                <p className="result-caption">
                  Classificação do modelo segundo os rótulos do dataset. A
                  estimativa não confirma nem descarta um diagnóstico.
                </p>
                <dl className="prediction-meta">
                  <div>
                    <dt>Modelo</dt>
                    <dd>{state.result.model_name}</dd>
                  </div>
                  <div>
                    <dt>Versão</dt>
                    <dd>{state.result.model_version}</dd>
                  </div>
                </dl>
                <PredictionExplanation prediction={state.result} />
                <p className="model-card-link">
                  <a
                    href={modelCardHref(state.result)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver cartão do modelo
                  </a>
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
