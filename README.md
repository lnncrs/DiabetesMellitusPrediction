# Diabetes Mellitus Prediction

**Predição de diabetes com uma interface usável e inteligência artificial explicável**

![UFABC Logo](assets/logotipo-ufabc-extenso.png)

Universidade Federal do ABC - Bacharelado em Ciência e Tecnologia<br />
Interação Humano-Computador

Lenin Cristi - RA 21030114<br />
Murilo Davanso - RA 11202230695<br />
Arthur Vieira Freitas de Jesus - RA 11202321538<br />
Igor Santos Botelho - RA 11202232309<br />
Enric - RA 11202320596<br />
Thalita Kelly Ferreira da Costa - RA 11202131854<br />
Leonardo Jae Yong Noh - RA 11202230594<br />

## Resumo

Projeto didático para explorar a explicabilidade de modelos de aprendizado de máquina e a usabilidade de uma interface em português para predição de diabetes.

A proposta integra **Ciência de Dados** em notebooks de preparação e treinamento, **MLOps** no registro de modelos em MLflow, **Engenharia de Software Backend** na construção de uma API em FastAPI + Uvicorn que busca e serve estes modelos e **Engenharia de Software Frontend** na criação de uma interface em Vite + React para uma UX intuitiva de predição de diabetes.

<mark>Os resultados têm finalidade educacional e não constituem diagnóstico médico.</mark>

## Início rápido

Voce vai precisar preparar o ambiente de ML, registrar um modelo, configurar e iniciar o backend e o frontend para utilizar a aplicação. Siga os passos abaixo para começar rapidamente.

Certifique-se de ter instalado:

- [git](https://git-scm.com/)
- [vscode (Visual Studio Code)](https://code.visualstudio.com/)
- [uv](https://docs.astral.sh/uv/)
- [Node.js 24 LTS](https://nodejs.org/)

Clone este repositório de https://github.com/lnncrs/DiabetesMellitusPrediction

### 1. Prepare o ambiente de ML

Abra um terminal na pasta do repositório, navegue até a pasta ml, instale as dependências:

```powershell
cd ml
uv sync --locked --python 3.12
```

### 2. Inicie o servidor MLflow

Abra um novo terminal na raiz do repositório e inicie o servidor MLflow a partir de `ml`:

```powershell
cd ml
New-Item -ItemType Directory -Force ../outputs/mlflow | Out-Null
uv run --locked mlflow server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///../outputs/mlflow/mlflow.db --artifacts-destination ../outputs/mlflow/artifacts
```

**A interface do MLflow estará disponível em <http://127.0.0.1:5000>.**

### 3. Prepare os dados

Execute o notebook [01-prepare-niddk-diabetes.ipynb](ml/notebooks/01-prepare-niddk-diabetes.ipynb) do início ao fim, **este notebook faz o download e preparação dos dados** utilizados.

### 4. Treinar & registrar o modelo

Com o servidor MLflow em execução, execute o notebook [03-mlflow-niddk-diabetes.ipynb](ml/notebooks/03-mlflow-niddk-diabetes.ipynb) do início ao fim, **este notebook treina e registra uma versão do modelo**.

### 5. Inicie o backend

Abra um novo terminal na pasta do repositório, navegue até a pasta backend e execute os comandos:

```powershell
cd backend
uv sync --locked --python 3.12
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
uv run --locked uvicorn app.main:app --reload
```

O arquivo `.env` de exemplo usa `APP_MLFLOW_MODEL_VERSION=latest`, que carrega a versão mais recente registrada na inicialização.

### 6. Inicie o frontend

Abra um novo terminal na pasta do repositório, navegue até a pasta frontend e execute os comandos:

```powershell
cd frontend
npm ci
npm run dev
```

**A interface web estará disponível em <http://127.0.0.1:5173>.**

## Estrutura do projeto

```text
.
├── assets/                     # Identidade visual
├── ml/
│   ├── notebooks/              # Preparação, treinamento e explicabilidade
│   └── pyproject.toml          # Ambiente Python de experimentação
├── backend/
│   ├── src/app/                # Aplicação FastAPI, saúde e predição
│   ├── tests/                  # Testes da API
│   └── pyproject.toml          # Ambiente Python da API
├── frontend/
│   └── src/                    # Formulário de predição e Home com status da API
├── data/
│   ├── uci-diabetes/           # Dados originais e Parquet do dataset UCI
│   └── niddk-diabetes/         # Dados originais e Parquet do dataset NIDDK Diabetes
├── outputs/
│   ├── mlflow/                 # Banco SQLite e artefatos do MLflow local
│   └── models/                 # Exportações opcionais de modelos
├── docs/                       # Documentação do projeto
├── .vscode/                    # Configurações e tarefas para o grupo
├── .gitignore                  # Inicialmente vazio
└── LICENSE                     # Licença MIT
```

As pastas `data/` e `outputs/` são ignoradas pelo Git e serão criadas pelos notebooks e processos que as utilizarem, quando não existirem. Os ambientes `.venv` serão criados localmente dentro de `ml/` e `backend/`.

## Ambiente local

Os ambientes de treinamento e backend usam Python 3.12 e são preparados com `uv` em `ml/.venv` e `backend/.venv`. As versões de MLflow, scikit-learn, XGBoost, NumPy, pandas, SciPy, cloudpickle e PyArrow são alinhadas nos dois projetos para carregar os pipelines serializados com as mesmas dependências. O ambiente frontend usa `npm install` e `package-lock.json`.

Após migrar de Python 3.14, sincronize os dois ambientes com `uv sync --locked` nas respectivas pastas e selecione o kernel Python 3.12 em Jupyter. Treine e registre uma nova versão do modelo com esse kernel antes de usá-la na API ou no Responsible AI. Se o SQLite local tiver sido criado por uma versão mais nova do MLflow, preserve o banco anterior e use um novo caminho para o servidor MLflow 2.16.2.

O `.gitignore` exclui ambientes virtuais, `node_modules`, arquivos locais de configuração e as pastas `data/` e `outputs/`.

### Datasets em avaliação

- [Early Stage Diabetes Risk Prediction - UCI](https://archive.ics.uci.edu/dataset/529/early+stage+diabetes+risk+prediction+dataset)

- [Diabetes - NIDDK](https://www.niddk.nih.gov/) distribuído pelo [MicrosoftLearning/AI-900-AIFundamentals](https://github.com/MicrosoftLearning/AI-900-AIFundamentals/blob/main/data/ml/diabetes.csv)

Ambos possuem notebooks separados de download, preparação e análise exploratória.

### Fluxo do projeto

O fluxo do projeto começa com a preparação dos dados, passa pelo treinamento e registro do modelo no MLflow e termina com sua disponibilização pela API e pela interface web. O ambiente `ml` reúne as ferramentas de aquisição, análise e visualização, além de scikit-learn, XGBoost e MLflow.

### Executando o MLflow localmente

Execute o servidor MLFlow a seguir no terminal a partir da raiz do repositório:

```powershell
cd ml
uv sync --locked --python 3.12
New-Item -ItemType Directory -Force ../outputs/mlflow | Out-Null
uv run --locked mlflow server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///../outputs/mlflow/mlflow.db --artifacts-destination ../outputs/mlflow/artifacts
```

Se o servidor já abriu esse banco com MLflow 2.16.2, reutilize-o após trocar para Python 3.12. Se a inicialização falhar por incompatibilidade de schema, preserve a pasta anterior e, com o servidor parado, use um novo diretório a partir de `ml`:

```powershell
New-Item -ItemType Directory -Force ../outputs/mlflow-2.16 | Out-Null
uv run --locked mlflow server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///../outputs/mlflow-2.16/mlflow.db --artifacts-destination ../outputs/mlflow-2.16/artifacts
```

Com o banco novo, execute o notebook 03 para registrar o modelo que a API vai carregar.

**A interface do MLflow estará disponível em <http://127.0.0.1:5000>.**

O notebook 03 registra parâmetros, métricas, artefatos e uma versão do modelo no MLflow local.

Cada execução cria uma nova rodada dentro do experimento `niddk-diabetes-xgboost`, que o notebook recarrega para conferir previsões.

### Preparando os dados

Prepare o ambiente de desenvolvimento na pasta `ml`:

```powershell
cd ml
uv sync --locked --python 3.12
```

O notebook 01 prepara os dados NIDDK. Os CSVs originais, metadados de origem e arquivos Parquet ficam em `data/`.

Downloads já existentes são reutilizados, mas `FORCE_DOWNLOAD = True` permite sobrescrevê-los. Durante a preparação, os notebooks também verificam tipos, valores ausentes e duplicados, estatísticas, balanceamento das classes e geram gráficos exploratórios.

- [Arquivo - Download e preparação - UCI](ml/notebooks/archive/prepare-uci-diabetes.ipynb) gera `data/uci-diabetes/diabetes.parquet`.

- [01 - Download e preparação - NIDDK Diabetes](ml/notebooks/01-prepare-niddk-diabetes.ipynb) gera `data/niddk-diabetes/diabetes.parquet`.

### Treinando o modelo

Com os dados NIDDK preparados pelo notebook 01, o notebook [02 - Classificação com XGBoost](ml/notebooks/02-xgboost-niddk-diabetes.ipynb) cria os conjuntos de treino e teste e avalia um classificador XGBoost.

O notebook [03 - XGBoost com MLflow](ml/notebooks/03-mlflow-niddk-diabetes.ipynb) registra o modelo no servidor local. O notebook [04 - Explicabilidade](ml/notebooks/04-explainable-niddk-diabetes.ipynb) avalia uma versão explícita registrada pelo 03, recupera os índices originais e gera relatórios globais e exemplos SHAP sem retreinar. Os notebooks [99 - Azure ML](ml/notebooks/99-azureml-niddk-diabetes.ipynb) e [99 - Responsible AI](ml/notebooks/99-responsible-niddk-diabetes.ipynb) usam o workspace Azure ML e podem ser executados com o servidor local desligado.

### Executando o Backend

Na configuração local, o backend FastAPI carrega o modelo que o notebook 03 registra no servidor MLflow.

Prepare o ambiente de execução do backend:

```powershell
cd backend
uv sync --locked --python 3.12
```

Ainda em `backend/`, copie `.env.example` para `.env`, configuração padrão busca a versão mais recente de `niddk-diabetes-xgboost`:

```dotenv
APP_MLFLOW_TRACKING_URI=http://127.0.0.1:5000
APP_MLFLOW_MODEL_NAME=niddk-diabetes-xgboost
APP_MLFLOW_MODEL_VERSION=latest
```

A variável `APP_MLFLOW_MODEL_VERSION` aceita `latest` ou um inteiro positivo, sendo que `latest` resolve a maior versão disponível na inicialização.

Depois de registrar o modelo e manter o MLflow ativo, inicie a API a partir de `backend/` com:

```powershell
uvicorn app.main:app --reload
```

**O backend estará disponível em <http://127.0.0.1:8000>.**

`GET /api/health/live` confirma que a API está em execução, enquanto `GET /api/health/ready` retorna 200 apenas quando o modelo foi carregado e 503 quando ele não está disponível.

Para prever, envie os oito atributos em português a `POST /api/predict`; a resposta inclui a classe, a probabilidade de diabetes e a identificação da versão usada.

O modelo é baixado apenas durante a inicialização e permanece em memória até o reinício, inclusive quando a versão é resolvida por `latest`.

Reinicie a API após alterar o `.env` ou registrar uma nova versão que deva ser usada. Se o MLflow estiver indisponível, a configuração for inválida ou o contrato do modelo for incompatível, os endpoints de health continuarão acessíveis e as previsões retornarão 503.

Exemplo de corpo JSON para `POST /api/predict`:

```json
{
  "gestacoes": 0,
  "glicose_plasmatica": 171,
  "pressao_arterial_diastolica": 80,
  "espessura_triceps": 34,
  "insulina_serica": 23,
  "imc": 43.50972593,
  "indice_hereditariedade_diabetes": 1.213191354,
  "idade": 21
}
```

Resposta exemplificativa da versão 4:

```json
{
  "predicted_class": 0,
  "probability_diabetes": 0.019996361806988716,
  "model_name": "niddk-diabetes-xgboost",
  "model_version": 4
}
```

**As classes 0 e 1 representam, respectivamente, os rótulos sem diabetes e diabetes; a probabilidade é a estimativa para a classe 1.**

O corpo não deve incluir identificador ou alvo e campos ausentes ou extras, valores negativos ou não finitos retornam 422, assim como valores fora do contrato numérico NIDDK.

Campos inteiros devem ser enviados como inteiros, e a API não é intercambiável com o dataset UCI.

### Executando o Frontend

A aplicação React, Vite e TypeScript consome a API e oferece uma interface para consulta do modelo. Em outro terminal, a partir da raiz execute:

```powershell
cd frontend
npm ci
npm run dev
```

**A interface web estará disponível em <http://127.0.0.1:5173>.**

O Vite encaminha chamadas a `/api` para o backend; como as portas 5173 e 8000 são fixas, elas devem estar livres antes de iniciar os serviços.

Na rota `/`, o formulário reúne os oito campos em português e apresenta a classe, a probabilidade, o nome e a versão do modelo após **Consultar modelo**.

A rota `/home` apresenta o projeto e verifica o status da API.

Os botões **Caso 1** a **Caso 5** preenchem o formulário com as linhas 0, 3, 8, 12 e 25 do NIDDK preparado.

Os valores, sem identificador ou alvo, estão versionados em `frontend/src/fixtures/predictionCases.ts` portanto, o frontend não acessa a pasta de dados local. Eles são apenas exemplos de preenchimento e só geram uma consulta quando **Consultar modelo** é acionado.

Todos os campos são obrigatórios e seguem o contrato numérico da API, a interface aguarda por até 30 segundos, informa carregamento e erros, impede envios duplicados e descarta resultados antigos quando os campos são alterados ou outro caso é selecionado.

**Limpar formulário** também cancela uma consulta pendente, e nenhum dado é persistido no navegador.

### Verificações

Em `backend/`:

```powershell
uv run --locked ruff format --check .
uv run --locked ruff check .
uv run --locked pyright
uv run --locked pytest
```

Em `frontend/`:

```powershell
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
```

### Avaliação e explicabilidade local

Após registrar um modelo pelo notebook 03, execute `ml/notebooks/04-explainable-niddk-diabetes.ipynb` no ambiente `ml` (Python 3.12). Informe `MODEL_VERSION` como inteiro positivo e mantenha o servidor MLflow local ativo. O notebook exige os metadados de dados, contrato e divisão treino/teste registrados pelo 03.

O MLflow registra uma nova execução de avaliação ligada à versão e à execução de treinamento. Os relatórios JSON e gráficos ficam também em `outputs/explainability/<modelo>/<versão>/<execução>/`. O relatório global usa métricas do teste completo e SHAP de uma amostra; os exemplos individuais não substituem o cálculo de explicações para novas consultas na API. O backend e o frontend atual já consomem esses artefatos. Em `backend/.env`, fixe `APP_MLFLOW_MODEL_VERSION` na versão avaliada e configure `APP_MLFLOW_EVALUATION_RUN_ID` com o ID da execução **de avaliação** exibido no final do notebook 04 (não o ID do treinamento). Reinicie a API depois de alterar a configuração.

O backend carrega o explicador uma vez, verifica proveniência e versões das dependências e calcula SHAP para cada nova consulta. `POST /api/predict` inclui `explanation`, com estado `available` ou `unavailable`, referência e contribuições na escala da probabilidade da classe 1. A predição continua disponível se a explicabilidade falhar. `GET /api/model/report` retorna `model_name`, `model_version`, `model_card` e `evaluation`. A documentação e a avaliação são opcionais e independentes (`null` quando ausentes); 503 indica que não há modelo pronto. A resposta não exporta exemplos de pacientes ou índices do dataset.

A tela mantém o resultado imediato e o bloco **Entender este resultado** inicialmente fechado. O link **Ver cartão do modelo** preserva a consulta e abre a documentação completa, a avaliação e os gráficos em uma página própria. Ela não usa as explicações pré-calculadas dos exemplos para novas consultas. O status de prontidão continua indicando a disponibilidade da predição, independentemente da explicabilidade.

Use apenas registros e artefatos confiáveis: a carga do explicador `cloudpickle` executa código Python. As versões de MLflow, SHAP, XGBoost, NumPy, pandas, scikit-learn e cloudpickle devem coincidir com `metadata/versions.json` da avaliação. Explicações descrevem o comportamento do modelo, não causas clínicas ou recomendações.

### Cartão do modelo e disponibilidade

No notebook 03, revise a seção **Documentação do modelo** e o dicionário `MODEL_DOCUMENTATION` antes de registrar uma versão. Os textos de finalidade, público, fora do escopo, proveniência, limitações e avaliações não realizadas são declarações da equipe. A data, a arquitetura, os parâmetros, os atributos e os tamanhos dos conjuntos são derivados do treinamento. O artefato `metadata/model_card.json` pertence à execução de origem da versão registrada.

O notebook 04 exige esse cartão, confere seu vínculo com o treinamento e acrescenta a descrição de Tree SHAP, a escala de saída e o background em `reports/global_report.json`. Para preencher o cartão completo de um modelo anterior, execute o **03 atualizado** e depois o **04**, selecionando a nova versão. Atualize `APP_MLFLOW_MODEL_VERSION` e `APP_MLFLOW_EVALUATION_RUN_ID` no backend e reinicie a API. As versões antigas continuam consultáveis, com documentação ausente explicitamente indicada; não adicionamos retrospectivamente textos a experimentos antigos.

`GET /api/health/status` agrega três estados independentes: `api` (`connected`), `mlflow` (`connected` ou `unavailable`) e `model` (`ready` ou `unavailable`), com data de verificação e identificação do modelo carregado. A conexão com o MLflow usa seu `/health`, com timeout curto e sem redirecionamento. Uma falha de MLflow não muda a prontidão do modelo em memória. Os endpoints `/live` e `/ready` mantêm seus contratos anteriores.

Na página de consulta, os indicadores usam texto e símbolos além de cores. A verificação ocorre ao abrir a página, a cada 30 segundos e pelo botão **Atualizar status**. Quando a API não responde corretamente, MLflow e modelo aparecem como **Não foi possível verificar**, sem inferir indisponibilidade dos serviços internos.

### Página do cartão e gráficos históricos

O link da consulta abre `/model-card?model=<nome>&version=<versão>&evaluation=<execução>`. A versão é explícita e o ID da avaliação vem da explicação daquele resultado. Quando a explicação está indisponível, o link abre apenas a versão, sem escolher automaticamente uma avaliação mais recente. O endereço é compartilhável e não contém os atributos enviados na consulta. O servidor de frontend deve oferecer fallback de `/model-card` para `index.html`, assim como já faz para `/home`.

A API consulta o registro configurado, sem depender do modelo em memória e sem desserializar modelos ou explicadores:

- `GET /api/models/{nome}/versions/{versão}/card?evaluation_run_id={id}`: documentação, avaliação selecionada e catálogo dos gráficos, incluindo ausências.
- `GET /api/models/{nome}/versions/{versão}/plots/{id}?evaluation_run_id={id}`: imagem PNG de um gráfico autorizado.

Os IDs de gráficos são mapeados a caminhos fixos no backend; não há endpoint para baixar caminhos arbitrários. A API confere o vínculo entre modelo, treino e avaliação antes de servir imagens e limita o tamanho dos PNGs. Registros ausentes retornam 404; combinações incompatíveis, 409; indisponibilidade do MLflow, 503. Documentação antiga ausente e gráficos não registrados são indicados na página. As consultas históricas exigem que o MLflow esteja acessível, mesmo quando a predição continua funcionando em memória.

A galeria separa treinamento, avaliação no teste e explicabilidade. Gráficos do autolog no treino são identificados como tal; a importância nativa do XGBoost é distinta da importância SHAP. O waterfall é um exemplo do notebook, não a consulta que abriu a página. Títulos e descrições acompanham as imagens; métricas e importância SHAP também aparecem em texto. Os demais gráficos ainda não possuem necessariamente tabelas de valores registradas.

## Licença

O código deste projeto é disponibilizado sob a licença [MIT](LICENSE).

A base de backend e frontend foi adaptada do projeto [SampleCodex](https://github.com/lnncrs/SampleCodex) que tem licença [MIT](https://opensource.org/licenses/MIT).

___

CMCC - Universidade Federal do ABC (UFABC) - Santo André - SP - Brasil
