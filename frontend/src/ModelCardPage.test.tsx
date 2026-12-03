import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { featureLabels } from './api/prediction'

const fetch = vi.fn<typeof globalThis.fetch>()
const evaluationId = 'e'.repeat(32)
function page(evaluation = false) {
  return {
    model_name: 'model',
    model_version: 2,
    training_run_id: 'train',
    evaluation_run_id: evaluation ? evaluationId : null,
    model_card: {
      schema_version: 1,
      model_name: 'model',
      training_run_id: 'train',
      dataset_sha256: 'hash',
      created_at: '2026-12-03T12:00:00Z',
      responsible: 'Equipe acadêmica',
      purpose: 'Viabilidade técnica.',
      intended_users: 'Estudantes',
      out_of_scope: ['Não usar em decisões clínicas.'],
      data_source: 'Fonte educacional',
      data_provenance: 'Transformações não estabelecidas.',
      limitations: ['Sem validade clínica.'],
      unevaluated: ['Calibração.'],
      training: {
        algorithm: 'XGBClassifier',
        pipeline_steps: ['classifier'],
        parameters: { max_depth: 3 },
        total_rows: 100,
        train_rows: 80,
        test_rows: 20,
        test_size: 0.2,
        random_state: 42,
        feature_columns: Object.keys(featureLabels),
        target: 'diabetes',
        class_labels: { '0': 'Sem diabetes', '1': 'Diabetes' },
      },
    },
    evaluation: evaluation
      ? {
          schema_version: 1,
          model_name: 'model',
          model_version: 2,
          training_run_id: 'train',
          evaluation_run_id: evaluationId,
          output_scale: 'probability_class_1',
          metrics: { accuracy_score: 0.9 },
          test_rows: 20,
          explained_rows: 10,
          feature_importance: Object.keys(featureLabels).map((feature) => ({
            feature,
            mean_abs_shap: 0.01,
          })),
          limitations: ['Uso educacional.'],
        }
      : null,
    plots: [
      {
        id: 'train-confusion',
        group: 'training',
        title: 'Matriz de confusão',
        description: 'Compara classes reais e previstas.',
        available: true,
      },
      {
        id: 'shap-example',
        group: 'explainability',
        title: 'Exemplo do notebook',
        description: 'Este exemplo não é a consulta atual.',
        available: false,
      },
    ],
  }
}
beforeEach(() => {
  window.history.replaceState({}, '', '/model-card?model=model&version=2')
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  cleanup()
  fetch.mockReset()
  vi.unstubAllGlobals()
})

it('shows the full card and missing plots without loading the consultation form', async () => {
  fetch.mockResolvedValueOnce(new Response(JSON.stringify(page())))
  render(<App />)
  expect(
    await screen.findByRole('heading', { name: 'Cartão do modelo · versão 2' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Não usar em decisões clínicas.')).toBeInTheDocument()
  expect(
    screen.getByText('Gráfico não registrado nesta versão ou avaliação.'),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Este exemplo não é a consulta atual.'),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Consultar modelo' }),
  ).not.toBeInTheDocument()
  expect(fetch.mock.calls[0][0]).toBe('/api/models/model/versions/2/card')
  fireEvent.error(screen.getByRole('img', { name: 'Matriz de confusão' }))
  expect(
    screen.getByText(/Não foi possível carregar esta imagem/),
  ).toBeInTheDocument()
})

it('pins the requested evaluation in both document and image URLs', async () => {
  window.history.replaceState(
    {},
    '',
    `/model-card?model=model&version=2&evaluation=${evaluationId}`,
  )
  fetch.mockResolvedValueOnce(new Response(JSON.stringify(page(true))))
  render(<App />)
  await screen.findByText('Viabilidade técnica.')
  expect(fetch.mock.calls[0][0]).toBe(
    `/api/models/model/versions/2/card?evaluation_run_id=${evaluationId}`,
  )
  expect(
    screen.getByRole('img', { name: 'Matriz de confusão' }),
  ).toHaveAttribute(
    'src',
    `/api/models/model/versions/2/plots/train-confusion?evaluation_run_id=${evaluationId}`,
  )
})

it('rejects another model version and allows retry', async () => {
  fetch.mockResolvedValueOnce(
    new Response(JSON.stringify({ ...page(), model_version: 3 })),
  )
  fetch.mockResolvedValueOnce(new Response(JSON.stringify(page())))
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('não corresponde')
  await userEvent.click(
    screen.getByRole('button', { name: 'Tentar novamente' }),
  )
  expect(await screen.findByText('Viabilidade técnica.')).toBeInTheDocument()
})

it('does not query the registry with an invalid address', async () => {
  window.history.replaceState({}, '', '/model-card?model=model&version=latest')
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Endereço do cartão inválido',
  )
  expect(fetch).not.toHaveBeenCalled()
})
