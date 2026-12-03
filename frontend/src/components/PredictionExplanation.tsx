import { featureLabels, type PredictionOutput } from '../api/prediction'
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
})
const points = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 2,
  signDisplay: 'always',
})

export function PredictionExplanation({
  prediction,
}: {
  prediction: PredictionOutput
}) {
  const explanation = prediction.explanation
  return (
    <details className="result-disclosure">
      <summary>Entender este resultado</summary>
      <section
        className="disclosure-content"
        aria-label="Explicação da predição"
      >
        {explanation.status === 'available' ? (
          <>
            <h3>Como o modelo chegou a este resultado</h3>
            <p>
              O valor de referência é {percent.format(explanation.base_value)},
              calculado a partir de uma amostra dos dados de treino. As
              contribuições abaixo somam-se a essa referência para chegar a{' '}
              {percent.format(prediction.probability_diabetes)}.
            </p>
            <p>
              Valores positivos aumentam a estimativa; negativos a reduzem. São
              pontos percentuais (p.p.), não causas clínicas nem recomendações
              de mudança.
            </p>
            <div
              className="explanation-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Tabela de contribuições, com rolagem horizontal se necessário"
            >
              <table className="explanation-table">
                <caption>
                  Contribuição de cada atributo nesta consulta (SHAP)
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Atributo</th>
                    <th scope="col">Valor informado</th>
                    <th scope="col">Contribuição</th>
                  </tr>
                </thead>
                <tbody>
                  {[...explanation.features]
                    .sort(
                      (a, b) =>
                        Math.abs(b.contribution) - Math.abs(a.contribution),
                    )
                    .map((feature) => (
                      <tr key={feature.name}>
                        <th scope="row">{featureLabels[feature.name]}</th>
                        <td>{number.format(feature.value)}</td>
                        <td>
                          {points.format(feature.contribution * 100)} p.p. (
                          {feature.contribution > 0
                            ? 'aumenta'
                            : feature.contribution < 0
                              ? 'reduz'
                              : 'neutra'}
                          )
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p>
              As contribuições dependem da referência escolhida. A soma dos
              valores exibidos pode diferir ligeiramente pelo arredondamento.
            </p>
          </>
        ) : (
          <p>
            Explicação indisponível. A predição foi concluída, mas não foi
            possível disponibilizar sua explicação.
          </p>
        )}
      </section>
    </details>
  )
}
