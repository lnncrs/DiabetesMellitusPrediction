import { useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'diabetes-accessibility-preferences'
const TEXT_SCALES = [100, 112.5, 125, 137.5, 150] as const
type TextScale = (typeof TEXT_SCALES)[number]
const formatTextScale = (scale: TextScale) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(scale)

type Preferences = {
  colorblindSafe: boolean
  highContrast: boolean | null
  textScale: TextScale
}

const defaultPreferences: Preferences = {
  colorblindSafe: false,
  highContrast: null,
  textScale: 100,
}

function readPreferences(): Preferences {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return defaultPreferences

    const value: unknown = JSON.parse(stored)
    if (!value || typeof value !== 'object') return defaultPreferences
    const preferences = value as Record<string, unknown>
    const textScale = TEXT_SCALES.find(
      (scale) => scale === preferences.textScale,
    )
    if (
      typeof preferences.colorblindSafe !== 'boolean' ||
      !textScale ||
      (preferences.highContrast !== null &&
        typeof preferences.highContrast !== 'boolean')
    )
      return defaultPreferences

    return {
      colorblindSafe: preferences.colorblindSafe,
      highContrast: preferences.highContrast,
      textScale,
    }
  } catch {
    return defaultPreferences
  }
}

function systemPrefersMoreContrast(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-contrast: more)').matches
  )
}

export function AccessibilityControls() {
  const [preferences, setPreferences] = useState(readPreferences)
  const [systemContrast, setSystemContrast] = useState(
    systemPrefersMoreContrast,
  )
  const [open, setOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const highContrast = preferences.highContrast ?? systemContrast
  const textScaleIndex = TEXT_SCALES.indexOf(preferences.textScale)
  const formattedTextScale = formatTextScale(preferences.textScale)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.colorPalette = preferences.colorblindSafe
      ? 'colorblind-safe'
      : 'default'
    root.dataset.highContrast = highContrast ? 'on' : 'off'
    root.style.fontSize =
      preferences.textScale === 100 ? '' : `${preferences.textScale}%`

    return () => {
      delete root.dataset.colorPalette
      delete root.dataset.highContrast
      root.style.fontSize = ''
    }
  }, [highContrast, preferences.colorblindSafe, preferences.textScale])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-contrast: more)')
    const handleChange = (event: MediaQueryListEvent) =>
      setSystemContrast(event.matches)
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  function updatePreferences(next: Preferences, message: string) {
    setPreferences(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setAnnouncement(message)
    } catch {
      setAnnouncement(
        `${message} Não foi possível salvar essa preferência neste navegador.`,
      )
    }
  }

  function closePanel() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="accessibility-toggle"
        aria-expanded={open}
        aria-controls="accessibility-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">◉</span> Acessibilidade
      </button>
      <section
        id="accessibility-panel"
        className="accessibility-panel"
        aria-labelledby="accessibility-title"
        hidden={!open}
      >
        <div className="accessibility-panel-heading">
          <h2 id="accessibility-title">Preferências de acessibilidade</h2>
          <button
            type="button"
            className="accessibility-close"
            onClick={closePanel}
          >
            Fechar
          </button>
        </div>
        <div className="accessibility-options" role="group" aria-label="Cores">
          <button
            type="button"
            className="accessibility-option"
            aria-pressed={preferences.colorblindSafe}
            onClick={() =>
              updatePreferences(
                {
                  ...preferences,
                  colorblindSafe: !preferences.colorblindSafe,
                },
                `Paleta segura para daltonismo ${
                  preferences.colorblindSafe ? 'desativada' : 'ativada'
                }.`,
              )
            }
          >
            Paleta segura para daltonismo
          </button>
          <button
            type="button"
            className="accessibility-option"
            aria-pressed={highContrast}
            onClick={() =>
              updatePreferences(
                { ...preferences, highContrast: !highContrast },
                `Alto contraste ${highContrast ? 'desativado' : 'ativado'}.`,
              )
            }
          >
            Alto contraste
          </button>
          <p className="accessibility-help">
            As cores atuais são o padrão. O contraste acompanha a configuração
            do sistema até você alterá-lo aqui.
          </p>
        </div>
        <div
          className="accessibility-options text-size-options"
          role="group"
          aria-label="Tamanho do texto"
        >
          <span>Tamanho do texto</span>
          <button
            type="button"
            className="accessibility-option text-size-button"
            aria-label="Diminuir tamanho do texto"
            disabled={textScaleIndex === 0}
            onClick={() => {
              const textScale = TEXT_SCALES[textScaleIndex - 1]
              updatePreferences(
                { ...preferences, textScale },
                `Tamanho do texto ajustado para ${formatTextScale(
                  textScale,
                )} por cento.`,
              )
            }}
          >
            A−
          </button>
          <span aria-label="Escala atual do texto">{formattedTextScale}%</span>
          <button
            type="button"
            className="accessibility-option text-size-button"
            aria-label="Aumentar tamanho do texto"
            disabled={textScaleIndex === TEXT_SCALES.length - 1}
            onClick={() => {
              const textScale = TEXT_SCALES[textScaleIndex + 1]
              updatePreferences(
                { ...preferences, textScale },
                `Tamanho do texto ajustado para ${formatTextScale(
                  textScale,
                )} por cento.`,
              )
            }}
          >
            A+
          </button>
        </div>
        <button
          type="button"
          className="accessibility-reset"
          onClick={() =>
            updatePreferences(
              defaultPreferences,
              'Preferências restauradas. O contraste volta a seguir a configuração do sistema.',
            )
          }
        >
          Restaurar padrão
        </button>
      </section>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </>
  )
}
