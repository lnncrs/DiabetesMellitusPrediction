import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { ServiceAvailability } from './components/ServiceAvailability'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('keeps model ready when MLflow is unavailable, with text beyond color', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          api: 'connected',
          mlflow: 'unavailable',
          model: 'ready',
        }),
      ),
    ),
  )
  render(<ServiceAvailability />)
  const status = screen.getByRole('status')
  expect(
    await within(status).findByText('Pronto para consulta', { exact: false }),
  ).toBeInTheDocument()
  expect(status).toHaveTextContent('API: Conectada')
  expect(status).toHaveTextContent('MLflow: Indisponível')
})

it('does not claim downstream services are offline when API cannot be reached and retries', async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          api: 'connected',
          mlflow: 'connected',
          model: 'unavailable',
        }),
      ),
    )
  vi.stubGlobal('fetch', fetch)
  render(<ServiceAvailability />)
  expect(
    await screen.findByText('Sem resposta válida', { exact: false }),
  ).toBeInTheDocument()
  expect(
    screen.getAllByText('Não foi possível verificar', { exact: false }),
  ).toHaveLength(2)
  await userEvent.click(
    screen.getByRole('button', { name: 'Atualizar status' }),
  )
  expect(
    await screen.findByText('Acessível', { exact: false }),
  ).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(2)
})
