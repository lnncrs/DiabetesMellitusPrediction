import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AccessibilityControls } from './components/AccessibilityControls'

beforeEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.colorPalette
  delete document.documentElement.dataset.highContrast
  document.documentElement.style.fontSize = ''
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  delete document.documentElement.dataset.colorPalette
  delete document.documentElement.dataset.highContrast
  document.documentElement.style.fontSize = ''
})

describe('opções de acessibilidade', () => {
  it('applies palette, contrast, and text-size preferences accessibly', async () => {
    const user = userEvent.setup()
    render(<AccessibilityControls />)

    const trigger = screen.getByRole('button', { name: /acessibilidade/i })
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await user.click(
      screen.getByRole('button', { name: 'Paleta segura para daltonismo' }),
    )
    await user.click(screen.getByRole('button', { name: 'Alto contraste' }))
    await user.click(
      screen.getByRole('button', { name: 'Aumentar tamanho do texto' }),
    )

    expect(document.documentElement).toHaveAttribute(
      'data-color-palette',
      'colorblind-safe',
    )
    expect(document.documentElement).toHaveAttribute('data-high-contrast', 'on')
    expect(document.documentElement.style.fontSize).toBe('112.5%')
    expect(
      screen.getByText('Tamanho do texto ajustado para 112,5 por cento.'),
    ).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByText('112,5%')).toHaveAttribute(
      'aria-label',
      'Escala atual do texto',
    )

    await user.keyboard('{Escape}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })

  it('persists preferences and can restore defaults', async () => {
    const user = userEvent.setup()
    const firstRender = render(<AccessibilityControls />)
    await user.click(screen.getByRole('button', { name: /acessibilidade/i }))
    await user.click(
      screen.getByRole('button', { name: 'Paleta segura para daltonismo' }),
    )
    firstRender.unmount()

    render(<AccessibilityControls />)
    await user.click(screen.getByRole('button', { name: /acessibilidade/i }))
    expect(
      screen.getByRole('button', { name: 'Paleta segura para daltonismo' }),
    ).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Restaurar padrão' }))
    expect(document.documentElement).toHaveAttribute(
      'data-color-palette',
      'default',
    )
    expect(document.documentElement.style.fontSize).toBe('')
  })
})
