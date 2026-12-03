import { useCallback, useEffect, useRef, useState } from 'react'

export type SpeechTarget = string
export type SpeechKind = 'question' | 'help'
export type SpeakText = (
  text: string,
  target: SpeechTarget,
  kind?: SpeechKind,
) => void

export function useSpeechPlayback() {
  const [activeTarget, setActiveTarget] = useState<SpeechTarget | null>(null)
  const [message, setMessage] = useState('')
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)

  useEffect(
    () => () => {
      if (utterance.current) {
        utterance.current.onend = null
        utterance.current.onerror = null
      }
      if (typeof window.speechSynthesis !== 'undefined')
        window.speechSynthesis.cancel()
    },
    [],
  )

  const stopSpeaking = useCallback(() => {
    if (utterance.current) {
      utterance.current.onend = null
      utterance.current.onerror = null
    }
    try {
      if (typeof window.speechSynthesis !== 'undefined')
        window.speechSynthesis.cancel()
      setMessage('Leitura interrompida.')
    } catch {
      setMessage('Não foi possível interromper o áudio.')
    }
    utterance.current = null
    setActiveTarget(null)
  }, [])

  const speak = useCallback<SpeakText>(
    (text, target, kind = 'question') => {
      if (activeTarget === target) {
        stopSpeaking()
        return
      }
      if (
        typeof window.speechSynthesis === 'undefined' ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        setMessage('A leitura em voz alta não está disponível neste navegador.')
        return
      }

      const nextUtterance = new SpeechSynthesisUtterance(text)
      nextUtterance.lang = 'pt-BR'
      nextUtterance.onend = () => {
        if (utterance.current !== nextUtterance) return
        utterance.current = null
        setActiveTarget(null)
        setMessage('Leitura concluída.')
      }
      nextUtterance.onerror = () => {
        if (utterance.current !== nextUtterance) return
        utterance.current = null
        setActiveTarget(null)
        setMessage('Não foi possível reproduzir o áudio.')
      }

      try {
        if (utterance.current) {
          utterance.current.onend = null
          utterance.current.onerror = null
        }
        window.speechSynthesis.cancel()
        utterance.current = nextUtterance
        window.speechSynthesis.speak(nextUtterance)
        setActiveTarget(target)
        setMessage(
          kind === 'question'
            ? 'Reproduzindo a pergunta.'
            : 'Reproduzindo a ajuda.',
        )
      } catch {
        utterance.current = null
        setActiveTarget(null)
        setMessage('Não foi possível reproduzir o áudio.')
      }
    },
    [activeTarget, stopSpeaking],
  )

  return { activeTarget, message, speak }
}
