import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { predictionCases } from './fixtures/predictionCases'

const mockFetch = vi.fn<typeof fetch>()
const result = {
  predicted_class: 1,
  probability_diabetes: 0.823,
  model_name: 'niddk-diabetes-xgboost',
  model_version: 5,
}
const originalSpeechSynthesis = Object.getOwnPropertyDescriptor(
  window,
  'speechSynthesis',
)

function expectedCaseValues(item: (typeof predictionCases)[number]) {
  return {
    ...item.values,
    imc: Number(item.values.imc.toFixed(2)),
    indice_hereditariedade_diabetes: Number(
      item.values.indice_hereditariedade_diabetes.toFixed(2),
    ),
  }
}

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    if (input === '/api/health/status')
      return Promise.resolve(
        new Response(
          JSON.stringify({
            api: 'connected',
            mlflow: 'connected',
            model: 'ready',
          }),
        ),
      )
    return mockFetch(input, init)
  })
})
afterEach(() => {
  cleanup()
  mockFetch.mockReset()
  vi.unstubAllGlobals()
  if (originalSpeechSynthesis)
    Object.defineProperty(window, 'speechSynthesis', originalSpeechSynthesis)
  else Reflect.deleteProperty(window, 'speechSynthesis')
})

describe('Formulário de predição', () => {
  it('opens the form at / with empty required fields and home navigation', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Predição de diabetes' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      '/home',
    )
    expect(screen.getAllByRole('spinbutton')).toHaveLength(8)
    for (const input of screen.getAllByRole('spinbutton')) {
      expect(input).toHaveValue(null)
      expect(input).toBeRequired()
    }
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('shows and reads each prototype question, stopping the previous field audio', async () => {
    class MockUtterance {
      lang = ''
      onend: ((event: SpeechSynthesisEvent) => void) | null = null
      onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null
      readonly text: string
      constructor(text: string) {
        this.text = text
      }
    }

    let spoken: SpeechSynthesisUtterance | undefined
    const cancel = vi.fn()
    const speak = vi.fn((utterance: SpeechSynthesisUtterance) => {
      spoken = utterance
    })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel, speak },
    })
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance)

    render(<App />)
    const descriptions = [
      'Qual é a idade da pessoa, em anos completos? Digite só o número inteiro, sem a palavra anos. Por exemplo: 35.',
      'Quantas vezes a pessoa já engravidou? Digite o número inteiro. Se nunca engravidou, digite zero.',
      'Qual é o valor da glicose no sangue, em miligramas por decilitro? Digite o número inteiro do exame, sem a unidade. Por exemplo: 110.',
      'Qual é a pressão arterial diastólica, a pressão mínima, em milímetros de mercúrio? Digite só o segundo número da pressão. Por exemplo: se for 120 por 80, digite 80.',
      'Qual é a espessura da dobra de pele do tríceps, em milímetros? Digite o número inteiro em milímetros. Por exemplo: 25.',
      'Qual é o valor da insulina no sangue, em microunidades por mililitro? Digite o número inteiro do exame, sem a unidade. Por exemplo: 80.',
      'Qual é o índice de massa corporal, o IMC? Digite o número, com vírgula ou ponto para as casas decimais. Por exemplo: 24,2.',
      'Qual é o índice de hereditariedade de diabetes, que resume o histórico de diabetes na família? Digite o número com vírgula ou ponto. Valores comuns ficam entre 0,1 e 1,3. Por exemplo: 0,4.',
    ]

    for (const description of descriptions) {
      expect(screen.getByText(description)).toBeInTheDocument()
    }
    expect(
      screen.getAllByRole('button', { name: 'Ouvir a pergunta' }),
    ).toHaveLength(8)
    expect(screen.getAllByText('Está com dúvida? Ver explicação')).toHaveLength(
      8,
    )

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Ouvir a pergunta' })[0],
    )
    expect(spoken?.text).toBe(descriptions[0])
    expect(spoken?.lang).toBe('pt-BR')

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Ouvir a pergunta' })[0],
    )
    expect(spoken?.text).toBe(descriptions[1])
    expect(cancel).toHaveBeenCalledTimes(2)
    await userEvent.click(
      screen.getByRole('button', { name: 'Parar de ouvir' }),
    )
    expect(screen.queryByRole('button', { name: 'Parar de ouvir' })).toBeNull()
    expect(cancel).toHaveBeenCalledTimes(3)
  })

  it.each(predictionCases)(
    '$name fills all eight fields without submitting',
    async (item) => {
      render(<App />)
      await userEvent.click(screen.getByRole('button', { name: item.name }))
      for (const [name, value] of Object.entries(expectedCaseValues(item))) {
        expect(document.getElementById(name)).toHaveValue(value)
      }
      expect(mockFetch).not.toHaveBeenCalled()
    },
  )

  it('posts numeric fields and shows the prediction and model version', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify(result)))
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    expect(await screen.findByText('82,3%')).toBeInTheDocument()
    expect(screen.getByText('Classe 1 · Diabetes')).toBeInTheDocument()
    expect(screen.getByText('niddk-diabetes-xgboost')).toBeInTheDocument()
    const [url, options] = mockFetch.mock.calls[0]
    expect(url).toBe('/api/predict')
    expect(options?.method).toBe('POST')
    expect(JSON.parse(options?.body as string)).toEqual(
      expectedCaseValues(predictionCases[0]),
    )
    expect(
      screen.getByRole('heading', { name: 'Resultado da predição' }),
    ).toHaveFocus()
  })

  it('clears fields and result', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify(result)))
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 2' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    await screen.findByText('82,3%')
    await userEvent.click(
      screen.getByRole('button', { name: 'Limpar formulário' }),
    )
    expect(screen.queryByText('82,3%')).not.toBeInTheDocument()
    expect(screen.getByText('Aguardando consulta')).toBeInTheDocument()
    for (const input of screen.getAllByRole('spinbutton'))
      expect(input).toHaveValue(null)
  })

  it('discards the old prediction when another case is selected', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify(result)))
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    await screen.findByText('82,3%')
    await userEvent.click(screen.getByRole('button', { name: 'Caso 3' }))
    expect(screen.queryByText('82,3%')).not.toBeInTheDocument()
  })

  it('does not submit an incomplete or fractional integer input', () => {
    render(<App />)
    const form = screen
      .getByRole('button', { name: 'Consultar modelo' })
      .closest('form')!
    fireEvent.submit(form)
    expect(mockFetch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Confira o campo')
  })

  it.each([503, 422, 500])(
    'handles HTTP %i without stale results',
    async (status) => {
      mockFetch.mockResolvedValue(new Response('Unavailable', { status }))
      render(<App />)
      await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
      await userEvent.click(
        screen.getByRole('button', { name: 'Consultar modelo' }),
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Consulta não concluída',
      )
      expect(screen.queryByText('82,3%')).not.toBeInTheDocument()
    },
  )

  it('handles a network failure and permits retry', async () => {
    mockFetch.mockRejectedValueOnce(new Error('network'))
    mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(result)))
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    await screen.findByRole('alert')
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    expect(await screen.findByText('82,3%')).toBeInTheDocument()
  })

  it('rejects malformed output', async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ...result, probability_diabetes: 2 })),
    )
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'resultado inválido',
    )
  })

  it('reset cancels the request and prevents a late result', async () => {
    let finish!: (response: Response) => void
    mockFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Consultar modelo' }),
    )
    expect(screen.getByRole('button', { name: 'Consultando…' })).toBeDisabled()
    await userEvent.click(
      screen.getByRole('button', { name: 'Limpar formulário' }),
    )
    finish(new Response(JSON.stringify(result)))
    await waitFor(() =>
      expect(screen.getByText('Aguardando consulta')).toBeInTheDocument(),
    )
    expect(screen.queryByText('82,3%')).not.toBeInTheDocument()
  })
})

const evaluationRunId = 'e'.repeat(32)
function explainedResult() {
  return {
    ...result,
    explanation: {
      status: 'available',
      evaluation_run_id: evaluationRunId,
      output_scale: 'probability_class_1',
      base_value: 0.5,
      features: Object.entries(predictionCases[0].values).map(
        ([name, value], index) => ({
          name,
          value,
          contribution: index === 0 ? 0.323 : 0,
        }),
      ),
    },
  }
}

async function submitExample() {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Caso 1' }))
  await userEvent.click(
    screen.getByRole('button', { name: 'Consultar modelo' }),
  )
  await screen.findByText('82,3%')
}

it('keeps the explanation collapsed and links to the exact card in a new tab', async () => {
  mockFetch.mockResolvedValueOnce(
    new Response(JSON.stringify(explainedResult())),
  )
  await submitExample()
  const summary = screen.getByText('Entender este resultado')
  expect(summary.closest('details')).not.toHaveAttribute('open')
  const link = screen.getByRole('link', {
    name: 'Ver cartão do modelo',
  })
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(link).toHaveAttribute(
    'href',
    `/model-card?model=niddk-diabetes-xgboost&version=5&evaluation=${evaluationRunId}`,
  )
  await userEvent.click(summary)
  expect(screen.getByRole('table')).toHaveAccessibleName(
    'Contribuição de cada atributo nesta consulta (SHAP)',
  )
  expect(mockFetch).toHaveBeenCalledTimes(1)
  expect(screen.getByText('82,3%')).toBeInTheDocument()
})

it('preserves the prediction when explanation data is missing or inconsistent', async () => {
  const payload = explainedResult()
  payload.explanation.features[0].contribution = 1
  mockFetch.mockResolvedValue(new Response(JSON.stringify(payload)))
  await submitExample()
  await userEvent.click(screen.getByText('Entender este resultado'))
  expect(screen.getByText(/Explicação indisponível/)).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
