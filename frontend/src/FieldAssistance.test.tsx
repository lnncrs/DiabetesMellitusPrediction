import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FieldAssistance } from './components/FieldAssistance'
import { useSpeechPlayback } from './hooks/useSpeechPlayback'

const originalSpeechSynthesis = Object.getOwnPropertyDescriptor(
  window,
  'speechSynthesis',
)

const question = 'Qual é o valor da glicose? Digite o número inteiro.'
const help = {
  what: 'A quantidade de açúcar no plasma do sangue.',
  where: 'Consulte o exame de sangue.',
  unknown: 'Sem o exame, não chute um valor.',
}

function renderFieldAssistance() {
  function TestFieldAssistance() {
    const { activeTarget, message, speak } = useSpeechPlayback()
    return (
      <>
        <FieldAssistance
          id="glicose_plasmatica"
          label="Glicose plasmática"
          question={question}
          input={
            <input
              id="glicose_plasmatica"
              aria-describedby="glicose_plasmatica-question"
            />
          }
          help={help}
          activeTarget={activeTarget}
          speak={speak}
        />
        {message && (
          <p className="sr-only" aria-live="polite">
            {message}
          </p>
        )}
      </>
    )
  }

  return render(<TestFieldAssistance />)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  if (originalSpeechSynthesis)
    Object.defineProperty(window, 'speechSynthesis', originalSpeechSynthesis)
  else Reflect.deleteProperty(window, 'speechSynthesis')
})

describe('ajuda acessível dos campos', () => {
  it('shows the question and keeps the expanded help collapsed initially', async () => {
    const user = userEvent.setup()
    renderFieldAssistance()

    expect(screen.getByText(question)).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'aria-describedby',
      'glicose_plasmatica-question',
    )
    expect(
      screen.getByRole('button', { name: 'Ouvir a pergunta' }),
    ).toBeInTheDocument()
    const summary = screen.getByText('Está com dúvida? Ver explicação')
    expect(summary.closest('details')).not.toHaveAttribute('open')

    await user.click(summary)
    expect(summary.closest('details')).toHaveAttribute('open')
    expect(screen.getByText(help.what)).toBeInTheDocument()
    expect(screen.getByText(help.where)).toBeInTheDocument()
    expect(screen.getByText(help.unknown)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ouvir esta ajuda' }),
    ).toBeInTheDocument()
  })

  it('speaks the question and expanded help separately and can stop either', async () => {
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

    const user = userEvent.setup()
    renderFieldAssistance()
    await user.click(screen.getByRole('button', { name: 'Ouvir a pergunta' }))
    expect(spoken?.text).toBe(question)
    expect(spoken?.lang).toBe('pt-BR')

    await user.click(screen.getByText('Está com dúvida? Ver explicação'))
    await user.click(screen.getByRole('button', { name: 'Ouvir esta ajuda' }))
    expect(spoken?.text).toBe(
      'Glicose plasmática. O que é: A quantidade de açúcar no plasma do sangue. Onde encontrar: Consulte o exame de sangue. Se você não souber: Sem o exame, não chute um valor.',
    )

    await user.click(screen.getByRole('button', { name: 'Parar de ouvir' }))
    expect(screen.getByText('Leitura interrompida.')).toHaveClass('sr-only')
    expect(cancel).toHaveBeenCalledTimes(3)
  })

  it('announces when voice playback is unavailable', async () => {
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: undefined,
    })
    vi.stubGlobal('SpeechSynthesisUtterance', undefined)

    const user = userEvent.setup()
    renderFieldAssistance()
    await user.click(screen.getByRole('button', { name: 'Ouvir a pergunta' }))

    expect(
      screen.getByText(
        'A leitura em voz alta não está disponível neste navegador.',
      ),
    ).toBeInTheDocument()
  })
})
