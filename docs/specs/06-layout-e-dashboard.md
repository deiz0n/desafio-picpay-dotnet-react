# 06 — Layout autenticado e dashboard (F5)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/06-layout-e-dashboard` · [#9](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/9)
- **Item do roadmap:** F5 — Layout e dashboard
- **ADRs:** [0008 — SPA e rotas](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0009 — Identidade visual DuduPay](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) · [0011 — TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md)

## Objetivo

Substituir a vitrine temporária da rota `/` pelo dashboard da conta autenticada, com saldo disponível, resumo mensal e últimas cinco movimentações. Incorporar a navegação autenticada ao layout compartilhado, mantendo o aviso para lojistas e o bônus de boas-vindas do cadastro.

## Decisões da entrevista

| Pergunta | Resposta |
| --- | --- |
| Transferência para lojistas e sino de notificações | Ocultar link e atalho de transferência para lojistas; mostrar selo `Lojista`; sino fica para F8 |
| Crédito inicial no extrato | Exibir `Crédito de boas-vindas`, selo `Boas-vindas`, sinal positivo e teal |
| Visibilidade do saldo | Botão acessível alterna entre `Ocultar saldo` e `Mostrar saldo` |

Nenhuma decisão arquitetural nova.

## Comportamento implementado

### Layout e navegação

- `AppShell` usa `AppHeader` e um `Outlet` para a página atual.
- Sem sessão, o cabeçalho apresenta a marca e o botão de tema.
- Com sessão, mostra `Início`, `Perfil`, nome da conta e `Sair`; para usuários comuns, também mostra `Transferir`. Lojistas recebem o selo `Lojista`.
- `Sair` usa o encerramento de sessão existente, que limpa token e cache. As guardas continuam protegendo as rotas.
- A vitrine temporária `src/features/showcase/` foi removida, incluindo seus testes específicos. A formatação monetária e os sinais das movimentações são cobertos nos testes do dashboard.

### Consultas e contrato

| Consulta autenticada | Resposta consumida |
| --- | --- |
| `GET /wallets/me` | `{ userId, balance }` |
| `GET /transactions/me/summary` | `{ month: "YYYY-MM", sent, received }` |
| `GET /transactions/me?limit=5` | Lista de `{ id, kind, value, counterparty, createdAt }` |

Os hooks próprios usam TanStack Query, as configurações globais de cache/retry e o cliente HTTP existente. Propagam o `AbortSignal` e expõem chaves de consulta para futuras invalidações. A lista é exibida na ordem recebida da API.

### Dashboard

1. Enquanto alguma resposta inicial não está disponível, exibe `Carregando dados da conta…` com `role="status"`.
2. Se alguma consulta falha, apresenta um alerta e `Tentar novamente`, que repete somente as consultas com erro.
3. Mostra o saldo disponível em BRL. O botão de visibilidade substitui apenas esse saldo por uma máscara; resumo e movimentações continuam visíveis. A preferência é local à montagem da página.
4. Mostra o mês do resumo em português e os totais recebido (`+`, teal) e enviado (`−`, neutro), com algarismos tabulares.
5. Mostra as movimentações com contraparte, data/hora no fuso do navegador, selo, sinal e valor. Entradas usam ícone de recebimento e teal; saídas usam ícone de envio e cor neutra. Ícones decorativos têm `aria-hidden="true"`.
6. `welcome_credit` não tem contraparte: recebe o título `Crédito de boas-vindas` e o selo `Boas-vindas`. Uma lista vazia mostra mensagem própria.
7. Usuários comuns veem o atalho `Nova transferência`; lojistas não o veem.

Valores da API em reais passam por `reaisToCents` e `formatBRL`. O mês é formatado com UTC para evitar mudança de mês pelo fuso; datas de movimentações usam o fuso local.

### Aviso e bônus inicial

`HomePage` mantém o banner de `state.notice` e o `WelcomeBonusDialog` separados das consultas do dashboard. Ao fechar o diálogo, remove `showWelcomeBonus` do estado do histórico com `replace`, preservando eventual aviso.

### Banco de dados

Nenhuma alteração. O front consome o mock existente; os endpoints reais de leitura do backend permanecem pendentes no roadmap.

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| Layout e rotas | `src/app/app-header.tsx`, `src/app/router.tsx` |
| Dashboard | `src/features/dashboard/api.ts`, `src/features/dashboard/dashboard-page.tsx` |
| Datas | `src/lib/date.ts` |
| Testes | `app-header.test.tsx`, `dashboard-page.test.tsx`, `date.test.ts`, `App.test.tsx`, `router.test.tsx`, `auth-flow.test.tsx`, `src/test/dashboard-handlers.ts` |

## Critérios de aceite → testes

| Critério | Teste | Tipo |
| --- | --- | --- |
| Mês e data em português | `date` › `formata mês YYYY-MM e datas ISO 8601 em português (pt-BR)` | unidade |
| Cabeçalho por sessão e tipo de conta; logout | `AppHeader` (2 testes) | componente com MSW |
| Saldo, resumo, BRL, sinais, ícones e crédito inicial; consulta com `limit=5` | `DashboardPage` › `exibe saldo disponível, resumo do mês (recebido com + e enviado com −) e últimas movimentações incluindo welcome_credit` | componente com MSW |
| Ocultar/revelar saldo e atalho ausente para lojista | `DashboardPage` › `permite ocultar e revelar o saldo pelo botão acessível e esconde o atalho Transferir para lojistas` | componente com MSW |
| Carregamento e lista vazia | `DashboardPage` › `exibe estado de carregando e estado vazio quando não há movimentações` | componente com MSW |
| Recuperação de erro com nova tentativa | `DashboardPage` › `exibe estado de erro com botão Tentar novamente quando a API falha e recarrega com sucesso` | componente com MSW |
| Dashboard real e cabeçalho na rota inicial | `App` › `mostra o dashboard real e navegação autenticada na rota inicial` | integração de rotas com MSW |
| Aviso preservado ao redirecionar lojista | `router e guardas de rota` › `redireciona lojista de /transferir para / com aviso e permite usuário comum` | integração de rotas com MSW |
| Cadastro → login → bônus sobre o dashboard; fechamento por botão/Escape | `fluxo integrado cadastro -> login -> bônus inicial na página inicial` (2 testes) | integração de rotas com MSW |

### Verificação final

- Front: 109 testes em 28 arquivos; lint, formatação, tipos e build aprovados.
- Backend: build sem warnings e formatação aprovados; 51 testes unitários e 37 de integração aprovados.
- Testes do backend executados no container oficial `mcr.microsoft.com/dotnet/sdk:10.0`, usando o Docker do Debian/WSL e artefatos em `/tmp`, sem alterar a configuração do projeto.
- Code review: aprovado após corrigir os ícones previstos no ADR 0009 e os algarismos tabulares do resumo; nenhuma melhoria adiada.

## Fora de escopo / melhorias futuras

- Formulário de transferência (F6), perfil editável (F7), notificações (F8) e container do front (F9).
- Integração com endpoints reais de leitura do backend.
- Verificação visual manual de layout e responsividade: jsdom não renderiza CSS; sem E2E conforme ADR 0013.

## Histórico

- 2026-11-28: entregue via `/goal` ([#9](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/9)).
