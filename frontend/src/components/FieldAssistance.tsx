import type { ReactNode } from 'react'
import type { SpeakText, SpeechTarget } from '../hooks/useSpeechPlayback'
import { QuestionPrompt } from './QuestionPrompt'

export type FieldHelp = {
  what: string
  where: string
  unknown: string
}

export function FieldAssistance({
  id,
  label,
  question,
  input,
  help,
  activeTarget,
  speak,
}: {
  id: string
  label: string
  question: string
  input: ReactNode
  help: FieldHelp
  activeTarget: SpeechTarget | null
  speak: SpeakText
}) {
  const helpTarget = `${id}-help`
  const helpText = `${label}. O que é: ${help.what} Onde encontrar: ${help.where} Se você não souber: ${help.unknown}`

  return (
    <div className="field-assistance">
      <QuestionPrompt
        id={`${id}-question`}
        target={`${id}-question`}
        text={question}
        activeTarget={activeTarget}
        speak={speak}
      />
      {input}
      <details className="field-help">
        <summary aria-label={`Está com dúvida? Ver explicação sobre ${label}`}>
          Está com dúvida? Ver explicação
        </summary>
        <div className="field-help-content">
          <h4>O que é</h4>
          <p>{help.what}</p>
          <h4>Onde encontrar</h4>
          <p>{help.where}</p>
          <h4>Se você não souber</h4>
          <p>{help.unknown}</p>
          <button
            type="button"
            className="field-help-audio"
            onClick={() => speak(helpText, helpTarget, 'help')}
          >
            {activeTarget === helpTarget
              ? 'Parar de ouvir'
              : 'Ouvir esta ajuda'}
          </button>
        </div>
      </details>
    </div>
  )
}
