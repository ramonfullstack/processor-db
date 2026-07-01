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

## Roadmap inicial

1. Persistir conexoes, usuarios e auditoria em PostgreSQL interno
2. Implementar adapters reais de MySQL e PostgreSQL
3. Publicar stream SSE para atualizacao de processos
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
