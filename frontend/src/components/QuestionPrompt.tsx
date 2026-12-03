import type { SpeakText, SpeechTarget } from '../hooks/useSpeechPlayback'

export function QuestionPrompt({
  id,
  target,
  text,
  activeTarget,
  speak,
}: {
  id: string
  target: SpeechTarget
  text: string
  activeTarget: SpeechTarget | null
  speak: SpeakText
}) {
  const isSpeaking = activeTarget === target

  return (
    <div className="field-question-prompt">
      <p id={id}>{text}</p>
      <button
        type="button"
        className="field-help-audio"
        onClick={() => speak(text, target, 'question')}
      >
        {isSpeaking ? 'Parar de ouvir' : 'Ouvir a pergunta'}
      </button>
    </div>
  )
}
