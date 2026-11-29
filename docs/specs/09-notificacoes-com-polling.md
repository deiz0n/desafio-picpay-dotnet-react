# 09 — Drawer de notificações com polling (F8)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/09-notificacoes-com-polling` · [#12](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/12)
- **Item do roadmap:** F8 — Drawer de notificações (polling)
- **ADRs:** [0008 — SPA e rotas](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0009 — Identidade visual](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) · [0011 — TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) · [0014 — Notificações persistidas e entregues por polling](../adr/0014-notificacoes-persistidas-com-polling.md) · [0017 — Dinheiro em decimal e centavos](../adr/0017-dinheiro-em-decimal-e-numeric.md)

## Objetivo

Entregar o sino de notificações no cabeçalho autenticado (`AppHeader`) para usuários comuns e lojistas, exibindo contador de transferências recebidas não lidas e um drawer lateral acessível alimentado por polling a cada 30 segundos, com marcação explícita de leitura individual e em lote.

## Decisões da entrevista

| Pergunta | Resposta aprovada |
| --- | --- |
| Quem vê o sino e onde fica | Usuários autenticados (`common` e `merchant`) no `AppHeader`; oculto para visitantes e durante carregamento inicial da sessão |
| Ciclo de polling | A cada `30 s` enquanto autenticado e com aba em foco (mesmo com o drawer fechado, para manter o contador atualizado); pausado em segundo plano (`refetchIntervalInBackground: false`) e retomado ao focar a janela |
| Quando marcar como lida | Somente por ação explícita (`Marcar como lida` ou `Marcar todas como lidas`); abrir ou fechar o drawer nunca altera o estado de leitura |
| Consistência de cache e concorrência | Sem atualização otimista e sem retry automático de mutação; cancelar queries em voo antes de mutar e reconsultar a lista canônica do servidor após confirmação (evitando marcar localmente itens que chegaram durante `read-all`) |
| Tratamento de erros (`404`, `500`/rede, `401`) | `PATCH 404` informa indisponibilidade e reconsulta a lista; `500`/rede preserva lista/contador conhecidos com botão de nova tentativa; `401` da sessão ativa encerra a sessão e redireciona ao `/login` |
| Primitivo visual do painel | Reutilizar `Dialog` de `radix-ui` já instalado no projeto estilizado como painel lateral à direita, sem adicionar novas dependências |

Nenhuma decisão arquitetural nova foi necessária; foram aplicados os ADRs `accepted` vigentes.

## Comportamento implementado

### Contrato consumido

```http
GET /notifications
Authorization: Bearer <token>
```

```http
PATCH /notifications/{id}
Authorization: Bearer <token>
Content-Type: application/json

{ "read": true }
```

```http
POST /notifications/read-all
Authorization: Bearer <token>
```

| Operação / Situação | Status | Resposta / Tratamento no front-end |
| --- | --- | --- |
| Listar notificações | `200` | Array de `{ id, type: "transfer_received", transferId, from: { id, name }, value, read, createdAt }`, mais recentes primeiro |
| Marcar uma como lida | `200` | Objeto da notificação atualizada; cancela polling em voo e reconsulta `GET /notifications` |
| Marcar todas como lidas | `204` | Sem corpo; cancela polling em voo e reconsulta `GET /notifications` |
| Notificação inexistente ou de outra conta | `404` | `ProblemDetails` (`code: "not_found"`); exibe alerta de indisponibilidade e reconsulta a lista |
| Sessão inválida/expirada | `401` | `httpRequest` dispara `notifyUnauthorized()` apenas se `getToken() === token` da requisição, limpa sessão e redireciona para `/login` |
| Falha de rede ou `500` | `0` / `500` | Sem carregamento prévio: erro inicial com `Tentar novamente`; com cache prévio: preserva lista e contador conhecidos e exibe alerta no painel |

### Fluxo, polling e proteção de sessão

1. `AppHeader` monta `<NotificationsDrawer />` quando `status === 'authenticated' && user !== null` (tanto para `common` quanto para `merchant`).
2. `useNotifications()` encapsula o transporte com `queryKey = ['notifications', 'me', userId]`, expondo apenas estado e ações de domínio (`items`, `unreadCount`, `isInitialLoading`, `isInitialError`, `isRefreshError`, `refetch`, `isMarking`, `readError`, `clearReadError`, `markRead`, `markAllRead`).
3. O polling roda com `refetchInterval: authenticated && !isMarking ? 30_000 : false`, `refetchIntervalInBackground: false` e `refetchOnWindowFocus: true`. Ao deslogar ou trocar de conta, queries em voo são abortadas via `AbortSignal` e o cache isolado por `userId` impede vazamento entre contas.
4. Em `httpRequest` (`src/shared/api/http-client.ts`), o disparo de `notifyUnauthorized()` ao receber `401` passou a exigir `getToken() === token`, impedindo que uma resposta atrasada de polling ou mutação de uma sessão anterior encerre uma nova sessão recém-autenticada.
5. Uma trava síncrona via `useRef` (`activeRead`) somada a `disabled={isMarking}` bloqueia cliques repetidos ou conflito entre leitura individual e leitura em lote antes mesmo da próxima renderização do React.

### Interface e acessibilidade

- **Sino no cabeçalho:** botão com ícone `Bell`, badge numérico (`99+` acima de 99) oculto de leitores de tela (`aria-hidden="true"`) e `aria-label` dinâmico (`"Notificações"`, `"Notificações (1 não lida)"`, `"Notificações (N não lidas)"`).
- **Drawer lateral:** `DialogPrimitive` (`radix-ui`) com `Title` (`"Notificações"`), `Description`, armadilha de foco modal, fechamento por botão `"Fechar notificações"` ou tecla `Escape` e devolução automática de foco ao botão do sino.
- **Itens da lista:** remetente (`item.from.name`), selo textual `Badge` (`"Não lida"` / `"Lida"` — sem depender só de cor), data/hora curta no fuso local (`formatShortDateTime`), ícone `ArrowDownLeft` e valor `+ R$ ...` em teal (`text-success`, convertido na borda com `reaisToCents` + `formatBRL`) e botão individual com `aria-label` contextualizado por remetente e valor (`"Marcar notificação de <nome> (<valor>) como lida"`).

### Banco de dados e mock

Nenhuma migration SQL nem alteração de código de produção no backend ou no wrapper do mock (endpoints já entregues na [SPEC 03](03-mock-api.md)). A suíte `frontend/mock/transfer-notifications.test.ts` foi ampliada para validar em disco (`db.json`) e em nova chamada `GET /notifications` a persistência de `read: true` após `PATCH /notifications/:id`.

### Código

| Camada (`frontend/`) | Arquivos principais |
| --- | --- |
| Tipos, API e hook de polling | `src/features/notifications/types.ts`, `api.ts`, `hooks.ts` |
| Componente do sino e drawer | `src/features/notifications/notifications-drawer.tsx` |
| Integração no layout e proteção HTTP | `src/app/app-header.tsx`, `src/shared/api/http-client.ts` |
| Testes e fixtures | `src/features/notifications/api.test.ts`, `hooks.test.tsx`, `notifications-drawer.test.tsx`, `notifications-flow.test.tsx`, `src/app/app-header.test.tsx`, `src/shared/api/http-client.test.ts`, `src/test/notification-fixtures.ts`, `src/test/dashboard-handlers.ts`, `mock/transfer-notifications.test.ts` |

## Critérios de aceite → testes

| Critério | Teste / arquivo | Tipo |
| --- | --- | --- |
| `GET`, `PATCH` (`{ read: true }`), `POST /read-all` (`204` sem corpo), Bearer, validação de ID e cancelamento | `API de notificações` (`9` casos) — `src/features/notifications/api.test.ts` | unidade / HTTP com MSW |
| Contador derivado, polling de `30 s`, pausa em segundo plano e retomada ao focar aba | `hook de notificações` › `conta não lidas...` e `pausa o polling...` — `hooks.test.tsx` | hook com MSW e timers falsos |
| Ausência de consulta sem sessão/carregando, cancelamento no logout e isolamento de cache por conta | `hook de notificações` › sessão, logout e troca de conta (`4` casos) — `hooks.test.tsx` | hook com MSW |
| `401` atrasado de token anterior não derruba nova sessão autenticada | `httpClient` › `ignora 401 atrasado de um token antigo...` — `src/shared/api/http-client.test.ts` | unidade com MSW |
| Leitura sem otimismo, bloqueio de duplicidade, proteção contra polling antigo, `404` e falhas sem retry | `hook de notificações` › mutações e concorrência (`8` casos) — `hooks.test.tsx` | hook com MSW |
| Sino com contador acessível, valor `+ BRL` em teal, `Lida`/`Não lida`, estados vazio/carregando/erro, `Escape` e foco | `NotificationsDrawer` (`5` casos) — `notifications-drawer.test.tsx` | componente com MSW |
| Sino visível para `common` e `merchant`, ausente para visitante, polling com painel fechado, persistência ao remontar, `404` e `401` | `AppHeader` (`app-header.test.tsx`) e `fluxo integrado de notificações no cabeçalho` (`notifications-flow.test.tsx`) | integração de rotas com MSW |
| Persistência física de `read: true` em disco (`db.json`) e releitura na API mock | `PATCH /notifications/:id marca notificação como lida...` — `mock/transfer-notifications.test.ts` | integração do servidor mock real |

### Verificação final

- Front-end: **278 testes em 41 arquivos** verdes (incluindo 30 novos testes dedicados em `features/notifications/` mais testes de regressão no cliente HTTP, cabeçalho e mock), `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm run build` limpos.
- Back-end: `dotnet build backend/Pagamentos.slnx` sem avisos, `dotnet format --verify-no-changes` limpo e `51` testes unitários verdes (nenhum arquivo do backend alterado).
- Code review (`/code-review develop...HEAD`): **aprovado** (as duas melhorias `🟡` identificadas — desacoplamento do retorno de `useNotifications` e `aria-label` contextualizado com remetente e valor — foram implementadas e testadas antes da SPEC).

## Fora de escopo / melhorias futuras

- Endpoints reais de `/notifications` no backend C#/.NET e gravação persistida ao concluir `POST /transfer` (itens próprios do roadmap).
- Entrega em tempo real via SSE ou SignalR substituindo o polling ([ADR 0014](../adr/0014-notificacoes-persistidas-com-polling.md)).
- Paginação, filtros ou exclusão de notificações.
- Container Docker do front-end (`F9`).

## Histórico

- 2026-11-28: entregue via `/goal` ([#12](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/12)).
