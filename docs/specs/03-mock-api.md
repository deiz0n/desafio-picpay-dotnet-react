# 03 — Mock da API (json-server + wrapper com regras e seed)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/03-mock-api` · [#6](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/6)
- **Item do roadmap:** F2 — Mock da API (json-server + wrapper com as regras e o seed)
- **ADRs:** [0012 — Mock da API com json-server e wrapper](../adr/0012-mock-da-api-com-json-server-e-wrapper.md) · [0013 — Testes do front com Vitest](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) · [0014 — Notificações persistidas com polling](../adr/0014-notificacoes-persistidas-com-polling.md) · [0016 — Sem tipo Administrador](../adr/0016-sem-tipo-de-usuario-administrador.md) · [0017 — Dinheiro em decimal e NUMERIC](../adr/0017-dinheiro-em-decimal-e-numeric.md)

## Objetivo

Entregar o servidor HTTP de mock da API DuduPay em `frontend/mock/` (`npm run mock` e `npm run mock:reset`) sobre `json-server@1.0.0-beta.15`, implementando todos os 12 endpoints, o seed dos 5 usuários e todas as regras de negócio e respostas de erro em Problem Details definidas em [frontend.md](../frontend.md) e alinhadas à [SPEC 02](02-fundacao-backend-cadastro.md).

## Decisões da entrevista

| Pergunta | Resposta |
| --- | --- |
| Linguagem de `frontend/mock/` | TypeScript (`frontend/mock/*.ts`) executado nativamente pelo Node 24 e validado por `tsc -b`, ESLint e Vitest |
| Formato de `from` em `GET /notifications` e `welcome_credit` em `GET /transactions/me/summary` | `from: { id, name }` nas notificações; `summary` com `{ month, sent, received }` somando apenas transferências (`welcome_credit` fora de `received`) |
| Rotas do `json-server` fora dos 12 endpoints | Interceptar `GET /users` (exigindo auth e `?search=`; sem `search` retorna `[]`) e delegar demais rotas não interceptadas ao `createApp(db)` do `json-server` |
| Arquivo `frontend/mock/db.json` e datas do seed | Ignorar `frontend/mock/db.json` no `.gitignore` (criado automaticamente no primeiro boot e restaurado por `npm run mock:reset`) e ancorar as datas das movimentações do seed no mês corrente |
| Alinhamento de `POST /users` com a SPEC 02 do backend | Espelhar todas as validações, normalizações e erros acumulados por campo da SPEC 02, além de abrir a carteira com R$ 1.000,00 e registrar a movimentação `welcome_credit` |

## Comportamento implementado

### Contrato

Todos os endpoints respondem JSON com CORS liberado (`Access-Control-Allow-Origin: *`, headers `Content-Type, Authorization, X-Mock-Authorizer`) e erros em Problem Details (`application/problem+json`) no formato `{ type, title, status, detail, code, errors? }`.

| Método e rota | Autenticação | Sucesso | Erros (`code`) |
| --- | --- | --- | --- |
| `POST /auth/login` | pública | `200` `{ token: "mock-token-<id>", user: { id, name, email, document, type } }` | `401 invalid_credentials` · `422 validation_error` (JSON malformado/vazio) |
| `POST /users` | pública | `201` `{ id, name, email, document, type }` — cria carteira com `1000.00` e movimentação `welcome_credit` | `409 email_taken` · `409 document_taken` · `422 validation_error` (todos os campos inválidos acumulados em `errors[]`) |
| `GET /users/me` | `Bearer` | `200` `{ id, name, email, document, type }` | `401 unauthorized` |
| `PATCH /users/me` | `Bearer` | `200` `{ id, name, email, document, type }` | `401 unauthorized` · `409 email_taken` · `422 invalid_current_password` · `422 validation_error` |
| `GET /users?search=` | `Bearer` | `200` array com 0 ou 1 item `{ id, name, type }` (busca exata por e-mail case-insensitive ou documento; ignora o próprio usuário; vazio → `[]`) | `401 unauthorized` |
| `GET /wallets/me` | `Bearer` | `200` `{ userId, balance }` | `401 unauthorized` |
| `GET /transactions/me` | `Bearer` | `200` array de `{ id, kind, value, counterparty, createdAt }` (mais recentes primeiro; `limit` padrão `20`) | `401 unauthorized` |
| `GET /transactions/me/summary` | `Bearer` | `200` `{ month: "YYYY-MM", sent, received }` (soma em centavos inteiros no mês corrente em UTC; `welcome_credit` não entra em `received`) | `401 unauthorized` |
| `POST /transfer` | `Bearer` | `201` `{ id, value, payer, payee, createdAt }` — debita pagador, credita recebedor, cria movimentações `sent`/`received` e notificação `transfer_received` | `401 unauthorized` · `422 invalid_value` · `422 validation_error` · `403 payer_mismatch` · `422 same_user` · `404 user_not_found` · `422 merchant_cannot_send` · `422 insufficient_balance` · `403 transfer_denied` (`X-Mock-Authorizer: deny`) · `503 authorizer_unavailable` (`X-Mock-Authorizer: down`) |
| `GET /notifications` | `Bearer` | `200` array de `{ id, type, transferId, from: { id, name }, value, read, createdAt }` (mais recentes primeiro) | `401 unauthorized` |
| `PATCH /notifications/:id` | `Bearer` | `200` notificação atualizada | `401 unauthorized` · `404 not_found` (id inexistente ou de outro usuário) · `422 validation_error` (`read` não booleano) |
| `POST /notifications/read-all` | `Bearer` | `204` sem corpo | `401 unauthorized` |

### Fluxo

1. Ao iniciar (`createMockServer`), `ensureDatabase` garante que `frontend/mock/db.json` exista (criando-o com `createSeedData` se ausente) e carrega o estado via `Low<MockDatabase>` (`lowdb`).
2. A cada requisição HTTP, o wrapper aplica os headers de CORS, responde `204` a `OPTIONS`, recarrega o banco (`await db.read()`) e verifica se a rota pertence aos 12 endpoints customizados.
3. Nas rotas protegidas, `authenticate` valida o header `Authorization: Bearer mock-token-<id>` e confirma que o usuário `<id>` existe no banco.
4. No `POST /transfer`, todas as validações e a leitura do header `X-Mock-Authorizer` ocorrem antes de qualquer mutação em `db.data`. Os cálculos de saldo usam centavos inteiros (`reaisToCents`).
5. Rotas fora das interceptadas são delegadas a `jsonServerApp.handler(req, res)` (`createApp(db)` do `json-server`).

### Banco de dados

Não há migration SQL nesta entrega. O estado do mock persiste em `frontend/mock/db.json` (ignorado pelo git) com cinco coleções: `users`, `wallets`, `transactions`, `transfers` e `notifications`. `npm run mock:reset` restaura o seed inicial.

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| `src/lib/` | `document.ts` (`isDigitsOnly`, `isValidCpf`, `isValidCnpj`), `document.test.ts` |
| `mock/` | `seed.ts` (tipos, seed dos 5 usuários, `ensureDatabase`, `resetDatabase`), `reset.ts`, `app.ts` (`createMockServer` e handlers dos 12 endpoints), `server.ts`, `json-server.d.ts` |
| `mock/*.test.ts` | `seed.test.ts` (2), `auth.test.ts` (6), `users.test.ts` (7), `wallets-transactions.test.ts` (3), `transfer-notifications.test.ts` (7) |
| Configuração | `package.json` (`json-server@1.0.0-beta.15`, scripts `mock` e `mock:reset`), `tsconfig.node.json`, `eslint.config.js`, `.gitignore` (`mock/db.json`) |

## Critérios de aceite → testes

| Critério | Teste | Tipo |
| --- | --- | --- |
| Dígitos ASCII puros | `document` › `reconhece quando a string contém apenas dígitos ASCII` | unidade |
| Validação de CPF | `document` › `valida CPF válido e rejeita tamanho errado, dígitos não numéricos, dígitos repetidos ou verificadores inválidos` | unidade |
| Validação de CNPJ | `document` › `valida CNPJ válido e rejeita tamanho errado, dígitos não numéricos, dígitos repetidos ou verificadores inválidos` | unidade |
| Seed com 5 usuários, carteiras, movimentações no mês corrente e notificações | `seed` › `gera os 5 usuários do contrato com documentos válidos, carteiras, movimentações no mês corrente e notificações` | unidade |
| Criação automática e reset do `db.json` | `seed` › `ensureDatabase cria o db.json se não existir e resetDatabase restaura o seed inicial` | unidade |
| Login válido (case-insensitive) sem expor senha | `auth` › `POST /auth/login retorna 200 com token mock-token-<id> e usuário sem senha quando credenciais estão corretas (case-insensitive no e-mail)` | integração |
| Login inválido (`401 invalid_credentials`) | `auth` › `POST /auth/login retorna 401 invalid_credentials em Problem Details para e-mail inexistente ou senha errada` | integração |
| Guard de autenticação Bearer (`401 unauthorized`) | `auth` › `rotas protegidas retornam 401 unauthorized sem token, com token malformado ou de usuário inexistente` | integração |
| JSON malformado (`422 validation_error`), CORS e delegação ao `json-server` | `auth` › `retorna 422 validation_error em Problem Details quando o JSON do corpo é malformado` · `responde a preflight CORS (OPTIONS) com 204 e headers permitidos` · `delega rotas não interceptadas ao createApp(db) do json-server` | integração |
| Cadastro com normalização, carteira R$ 1.000,00 e `welcome_credit` | `users` › `POST /users cria usuário comum ou lojista com e-mail normalizado, carteira com R$ 1.000,00 e movimentação welcome_credit` | integração |
| Duplicidade de e-mail e documento (`409`) | `users` › `POST /users retorna 409 email_taken e 409 document_taken com errors no campo correspondente` | integração |
| Validação acumulada no cadastro (`422 validation_error`) | `users` › `POST /users retorna 422 validation_error acumulando todos os campos inválidos (nome, e-mail, senha, tipo, documento CPF/CNPJ)` | integração |
| Leitura e edição de perfil (`GET /users/me` e `PATCH /users/me`) | `users` › `GET /users/me retorna o usuário autenticado sem o campo password` · `PATCH /users/me atualiza nome, e-mail e senha (exigindo currentPassword correta) e persiste no banco` · `PATCH /users/me retorna 409 email_taken, 422 invalid_current_password e 422 validation_error` | integração |
| Busca exata de destinatário (`GET /users?search=`) | `users` › `GET /users?search= encontra por e-mail ou documento exato, ignora o próprio usuário, retorna [] quando vazio e omite email/document/password` | integração |
| Saldo, extrato ordenado com `limit` e resumo mensal | `wallets-transactions` › `GET /wallets/me retorna userId e balance da carteira do usuário autenticado` · `GET /transactions/me retorna movimentações do usuário mais recentes primeiro com counterparty e respeita limit` · `GET /transactions/me/summary retorna month, sent e received do mês corrente sem somar welcome_credit em received` | integração |
| Transferência válida debita, credita, cria movimentações e notificação | `transfer-notifications` › `POST /transfer debita pagador, credita recebedor, registra movimentações sent/received e cria notificação transfer_received para o recebedor` | integração |
| Rejeições de transferência (`422`, `403`, `404`, `503`) mantêm saldos inalterados | `transfer-notifications` › `POST /transfer retorna 422 para invalid_value (value <= 0), same_user (payer == payee), merchant_cannot_send e insufficient_balance sem alterar saldos` · `POST /transfer retorna 403 payer_mismatch quando payer != usuário autenticado e 404 user_not_found para recebedor inexistente sem alterar saldos` · `POST /transfer respeita X-Mock-Authorizer: deny (403 transfer_denied) e down (503 authorizer_unavailable) sem alterar saldos` | integração |
| Listagem e leitura de notificações (`GET`, `PATCH /:id`, `POST /read-all`) | `transfer-notifications` › `GET /notifications lista notificações do usuário autenticado mais recentes primeiro com from { id, name }` · `PATCH /notifications/:id marca notificação como lida e retorna 404 para id inexistente ou de outro usuário` · `POST /notifications/read-all marca todas as notificações do usuário como lidas e retorna 204` | integração |

## Fora de escopo / melhorias futuras

- 🟡 (review) `frontend/mock/app.ts` concentra todos os handlers HTTP num único arquivo (~1180 linhas). Como o mock é um artefato de suporte ao front ([ADR 0012](../adr/0012-mock-da-api-com-json-server-e-wrapper.md)), foi mantido em arquivo único; caso ganhe novos endpoints, dividir por recurso (`auth`, `users`, `wallets`, `transfer`, `notifications`).
- Quando `PATCH /users/me` altera o nome do usuário, os snapshots de `counterparty.name` e `from.name` em movimentações e notificações passadas permanecem com o nome do momento em que ocorreram.
- Cliente HTTP do front, TanStack Query e telas consomem este mock a partir da fatia F3.

## Histórico

- 2026-11-28: entregue via `/goal` ([#6](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/6)).
- 2026-11-28: a [F7 (SPEC 08)](08-perfil-editavel.md) ampliou o teste de edição do perfil para conferir o arquivo persistido, uma nova leitura pela API e a rejeição da senha antiga após a troca. Nenhuma alteração nos handlers ou contrato ([#11](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/11)).
