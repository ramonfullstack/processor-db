# DB Process Manager

Console web para monitoramento e encerramento seguro de processos em bancos de dados, com foco inicial em MySQL e PostgreSQL.

## MVP

- Cadastro de conexoes com permissao por acao
- Listagem de processos em tempo real
- Filtros por usuario, database, duracao e estado
- Kill query/session com confirmacao
- Auditoria de acoes
- Dashboard com visao resumida de risco operacional

## Stack

- `apps/web`: Next.js App Router
- `apps/api`: NestJS com camada de adapters por banco
- `packages/shared`: contratos, tipos e heuristicas compartilhadas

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
