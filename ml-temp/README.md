# Ambiente de teste para o Responsible AI

Este projeto uv usa Python 3.10, a versão principal e secundária encontrada no componente Responsible AI do Azure. O restante do projeto usa os ambientes 3.12 de `ml` e `backend`.

Na raiz do repositório:

```powershell
uv sync --project ml-temp --locked --python 3.10
```

1. Abra o notebook 04 em `ml/notebooks` e selecione `ml-temp/.venv/Scripts/python.exe` como kernel.
2. Execute o 04 para treinar e publicar uma versão do modelo. Ele usa a configuração Azure existente em `ml/.env` e exibe a versão registrada.
3. Informe essa versão em `MODEL_VERSION` no notebook 05. O 05 lê das tags do modelo as versões das MLTables e pode continuar no kernel padrão de `ml`.
