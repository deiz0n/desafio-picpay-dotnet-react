# 04 — Dados e sessão do front-end (cliente HTTP, TanStack Query e rotas protegidas)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/04-dados-e-sessao` · [#7](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/7)
- **Item do roadmap:** F3 — Dados e sessão (cliente HTTP, TanStack Query, rotas protegidas)
- **ADRs:** [0008 — SPA React + Vite + TypeScript com react-router-dom](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0011 — Estado de servidor com TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front com Vitest, Testing Library e MSW](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md)

## Objetivo

Construir a camada de comunicação com a API, gestão de sessão autenticada, estado de servidor (TanStack Query), roteamento com guardas (`react-router-dom`) e setup do MSW no Vitest, deixando a base pronta para as telas reais das fatias F4 a F8.

## Decisões da entrevista

| Pergunta | Resposta |
| --- | --- |
| Validação da sessão ao recarregar | Chamar `GET /users/me` na subida quando houver token em `localStorage`, exibindo estado de carregamento e limpando a sessão caso a API responda `401` |
| Rotas provisórias e guarda de lojista | Manter a `Showcase` temporariamente em `/` (protegida), placeholders mínimos em `/login`, `/cadastro`, `/perfil` e `/transferir`, e já incluir a guarda de lojista em `/transferir` |
| Erros no cliente HTTP e `retry` | Classe `ApiError` única (Problem Details + `network_error` + `unknown_error`) e `QueryClient` sem retry para erros `4xx` |
| Organização de pastas | Criar `src/app/`, `src/shared/api/` e `src/features/auth/` conforme [frontend.md](../frontend.md), mantendo `src/lib/` e `src/components/` da F1 intactos |

## Comportamento implementado

### Cliente HTTP e erros (`src/shared/api/`)

- **Base URL:** lida de `import.meta.env.VITE_API_URL`, com padrão `http://localhost:3000`.
- **Autenticação:** envia `Authorization: Bearer <token>` automaticamente em todas as requisições (exceto quando `options.auth === false`) usando o token salvo em `localStorage` (`dudupay-token`, protegido com `try/catch`).
- **Respostas:** `200`/`201` devolvem JSON tipado; `204` devolve `undefined`; cancelamento solicitado pelo `AbortSignal` ou identificado como `AbortError` propaga o erro original para o TanStack Query, sem virar `network_error`.
- **Erros (`ApiError`):**
  - `application/problem+json` → `ApiError.fromProblemDetails` preservando `status`, `code`, `title`, `detail` e `errors: readonly FieldError[]`.
  - Falha de rede → `ApiError.network()` (`status: 0`, `code: 'network_error'`).
  - Erro HTTP inesperado sem Problem Details → `ApiError.unknown(status)` (`code: 'unknown_error'`).
- **Evento global de `401`:** quando uma requisição **com token** recebe `401`, o cliente dispara `onUnauthorized()`. Requisições sem token (ex.: `POST /auth/login` com `auth: false`) não disparam o evento.

### TanStack Query e sessão (`src/shared/api/query-client.ts`, `src/features/auth/`)

- `createAppQueryClient`: configura `staleTime: 30_000`, `refetchOnWindowFocus: false`, `mutations.retry: false` e `queries.retry` via `shouldRetryQuery` (não repete em `ApiError` `4xx`; até 1 retry em `5xx`/rede; desabilitável via `{ retry: false }` nos testes).
- `AuthProvider` / `useAuth`:
  - Ao montar com token salvo, executa `GET /users/me` (`['auth', 'me', token]`) mantendo `status: 'loading'` até a resposta.
  - Assina `onUnauthorized` para chamar `logout()` automaticamente quando qualquer requisição autenticada retornar `401`.
  - `setSession(token, user)` grava o token e popula o cache; `updateUser(user)` atualiza o perfil em memória/cache; `logout()` limpa `localStorage`, estado local e chama `queryClient.clear()`.

### Rotas e guardas (`src/features/auth/route-guards.tsx`, `src/app/`)

- `RequireAuth`: protege `/`, `/perfil` e `/transferir`. Sem sessão, redireciona para `/login` preservando `state.from` (`pathname + search`).
- `RequireGuest`: protege `/login` e `/cadastro`. Com sessão válida, redireciona para `/`.
- `RequireCommonUser`: dentro de `RequireAuth`, protege `/transferir`. Para `user.type === 'merchant'`, redireciona para `/` com `state.notice = 'Lojistas só podem receber transferências.'`, exibido em um banner `role="status"` na rota inicial.
- `AppProviders`: compõe `ThemeProvider` → `QueryClientProvider` → `AuthProvider`.
- `App`: envolve `<AppRoutes />` em `<AppProviders>` + `<BrowserRouter>`.

### Testes com MSW (`src/test/msw.ts`, `src/test/setup.ts`)

- `mswServer` (`msw/node` v3) inicia no `beforeAll`, reseta handlers no `afterEach` e fecha no `afterAll`.
- `onUnhandledFrame` falha em qualquer chamada HTTP não mockada do app, mas libera `127.0.0.1` para que os testes reais do servidor mock (`frontend/mock/*.test.ts`) continuem passando sem ruído.

### Banco de dados

Nenhum. Estado local em `localStorage` (`dudupay-token`).

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| `src/shared/api/` | `token-storage.ts`, `api-error.ts`, `http-client.ts`, `query-client.ts` (+ `*.test.ts`) |
| `src/features/auth/` | `types.ts`, `auth-context.ts`, `auth-provider.tsx`, `route-guards.tsx` (+ `auth-provider.test.tsx`) |
| `src/app/` | `providers.tsx`, `router.tsx`, `router.test.tsx` |
| `src/test/` e `src/` | `msw.ts`, `setup.ts`, `App.tsx`, `App.test.tsx` |
| Dependências (exatas) | `react-router-dom@7.18.7`, `@tanstack/react-query@5.108.4`, `msw@3.0.8` (`devDependencies`) |

## Critérios de aceite → testes

| Critério | Teste | Tipo |
| --- | --- | --- |
| Lê, grava, limpa e trata erros no `localStorage` | `token-storage` (3 testes) | unidade |
| Constrói `ApiError` para Problem Details, rede e erro desconhecido | `api-error` (2 testes) | unidade |
| `httpClient` envia `Bearer`, lê JSON/`204`, converte Problem Details e erro de rede | `http-client` (4 testes com MSW) | unidade |
| `401` com token dispara `onUnauthorized`; sem token não dispara | `http-client` (2 testes com MSW) | unidade |
| `QueryClient` não repete `4xx` e permite retry em `5xx`/rede | `query-client` (2 testes) | unidade |
| `AuthProvider` valida token via `GET /users/me`, limpa sessão em `401`, limpa cache no `logout` e valida uso dentro do provider | `AuthProvider` (5 testes com MSW) | componente |
| Rota protegida redireciona para `/login` preservando origem; visitante autenticado vai para `/` | `router e guardas de rota` (3 testes com MSW) | componente |
| Lojista em `/transferir` vai para `/` com aviso; comum acessa | `router e guardas de rota` (1 teste com MSW) | componente |
| Requisição autenticada com `401` derruba a sessão e leva para `/login` | `router e guardas de rota` (1 teste com MSW) | componente |
| `App` renderiza cabeçalho, botão de tema e vitrine autenticado | `App` (3 testes) | componente |

## Fora de escopo / melhorias futuras

- 🟡 (review) Se o servidor estiver fora do ar (`500` ou `network_error`, não `401`) durante o `GET /users/me` na subida com token salvo, o app redireciona para `/login` sem apagar o token, em vez de mostrar uma tela dedicada com botão "Tentar novamente".
- Telas reais de login/cadastro (F4), layout/dashboard substituindo a `Showcase` (F5), transferência (F6), perfil (F7) e drawer de notificações (F8).

## Histórico

- 2026-11-28: entregue via `/goal` ([#7](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/7)).
- 2026-11-28: a [F6 (SPEC 07)](07-tela-de-transferencia.md) corrigiu a preservação de cancelamento pelo estado do `AbortSignal`. O teste da busca de destinatário demonstrou um cancelamento que não era reconhecido apenas por `instanceof DOMException`; o erro original agora é propagado ([#10](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/10)).
