# DB Process Manager

Console web para monitoramento e encerramento seguro de processos em bancos de dados, com foco inicial em MySQL e PostgreSQL.

## Visao geral

Este monorepo contem:

- apps/web: interface web em Next.js
- apps/api: API em NestJS
- packages/shared: contratos e regras compartilhadas

## Como executar localmente

### 1. Instalar dependencias

```bash
npm install
```

### 2. Subir a API e o web na raiz

```bash
npm run dev
```

Esse comando inicia os dois serviços ao mesmo tempo:

- API em http://localhost:3001
- Web em http://localhost:3002

### 3. Executar separadamente

```bash
npm run dev:api
npm run dev:web
```

## Scripts disponiveis

- npm run dev: inicia API e web simultaneamente
- npm run dev:api: sobe somente a API
- npm run dev:web: sobe somente o frontend
- npm run build: gera os builds dos pacotes/workspaces
- npm run lint: valida o codigo dos workspaces

## MVP

- Cadastro de conexoes com permissao por acao
- Listagem de processos em tempo real
- Filtros por usuario, database, duracao e estado
- Kill query/session com confirmacao
- Auditoria de acoes
- Dashboard com visao resumida de risco operacional

## Stack

- apps/web: Next.js App Router
- apps/api: NestJS com camada de adapters por banco
- packages/shared: contratos, tipos e heuristicas compartilhadas

## Estrutura

```text
apps/
  api/
  web/
packages/
  shared/
```

## Adapters reais

Os adapters de MySQL e PostgreSQL usam drivers reais (`mysql2` e `pg`):

- listagem le `information_schema.PROCESSLIST` (MySQL) e `pg_stat_activity` (PostgreSQL)
- kill query executa `KILL QUERY <id>` / `pg_cancel_backend(pid)`
- kill session executa `KILL <id>` / `pg_terminate_backend(pid)`
- a propria sessao do gerenciador e excluida da listagem

As senhas e certificados sao resolvidos em runtime pelo `SecretResolverService`.
Para as conexoes de exemplo, defina as variaveis de ambiente antes de subir a API:

```bash
export DBPM_MYSQL_PROD_PASSWORD=...
export DBPM_PG_STAGING_PASSWORD=...
export DBPM_PG_STAGING_CA_CERT=...   # conteudo PEM do CA (opcional)
```

Conexoes com `transport: ssh-tunnel` ainda retornam erro explicito ate o tunel
ser implementado.

## Roadmap inicial

1. Persistir conexoes, usuarios e auditoria em PostgreSQL interno
2. Publicar stream SSE para atualizacao de processos
3. Abrir e reciclar tunnels SSH por conexao
4. Adicionar locks, explain e metricas avancadas

## Modelo de seguranca

- Connection string nunca exposta em texto plano apos cadastro
- Permissoes separadas entre leitura, kill query e kill session
- Confirmacao obrigatoria para acoes destrutivas
- Auditoria com usuario, alvo, timestamp, motivo e snapshot da query

## Preparado para SSH e ambientes restritos

- Modelo de conexao com transport: direct ou transport: ssh-tunnel
- Suporte a chave privada SSH, passphrase e CA/client certificates via referencia de segredo
- Segredos modelados como metadata criptografada ou secretRef, sem trafegar valor bruto no contrato principal
- Estrutura pronta para integrar Vault, variaveis de ambiente ou cloud secret managers

## O que falta implementar

- Resolver secretRef em runtime
- Abrir e reciclar tunnels SSH por conexao
- Teste real de conectividade com timeout, healthcheck e rotacao de chave
- Politicas de expiracao, masking e auditoria de uso de segredo
