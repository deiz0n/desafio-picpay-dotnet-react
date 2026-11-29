# 11 — Redesign do shell e do dashboard com animações

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/11-redesign-e-animacoes` · [#14](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/14)
- **Item do roadmap:** Redesign do shell e do dashboard no padrão fintech + animações nas transições
- **ADRs:** [0020 — Dashboard denso no desktop e enxuto no celular](../adr/0020-dashboard-denso-no-desktop-e-enxuto-no-celular.md) · [0021 — Animações com `<ViewTransition>` e `tw-animate-css`](../adr/0021-animacoes-com-viewtransition-e-tw-animate-css.md)

## Objetivo

Deixar o DuduPay com cara de app de banco: o shell ganha menu do avatar e navegação inferior no celular; o dashboard vira uma grid com card de saldo herói, ações rápidas, resumo do mês com barra e movimentações agrupadas por dia; trocas de página e entrada de conteúdo passam a ser animadas, sempre respeitando `prefers-reduced-motion`. Sem mudança de contrato da API, mock ou backend.

## Decisões da entrevista

| Pergunta | Resposta |
| --- | --- |
| Fatiamento | Dois goals: **11** (base, shell, dashboard, animações) e **12** (extrato `/extrato` + nova transferência com stepper, sucesso animado e toasts) |
| Técnica de animação | `<ViewTransition>` do React 19.3 + `tw-animate-css`, com fallback CSS ([ADR 0021](../adr/0021-animacoes-com-viewtransition-e-tw-animate-css.md)) |
| Densidade | Novo ADR substitui só a regra "poucos elementos por tela" do 0009 ([ADR 0020](../adr/0020-dashboard-denso-no-desktop-e-enxuto-no-celular.md)) |
| Ações rápidas | Só as reais: Transferir (só comum), Notificações, Perfil. "Extrato" entra no goal 12 |
| Gráfico do resumo | Barra comparativa em CSS, sem biblioteca |
| Padrões assumidos | Botão de tema continua no cabeçalho (visitantes também precisam dele); olho do saldo com rótulo que muda, **sem** `aria-pressed` (os dois juntos confundem o leitor de tela) |

## Comportamento implementado

### Shell

| Peça | Comportamento |
| --- | --- |
| Cabeçalho | Fixo no topo (`sticky`), `max-w-5xl`. Marca (ícone em gradiente + "DuduPay"); nav "Principal" com ícones (Início · Transferir só para comum · Perfil), escondida abaixo de `md`; à direita sino, tema e avatar |
| Menu da conta | Avatar com iniciais (`aria-label` "Abrir menu da conta de {nome}") abre `DropdownMenu` com nome, e-mail, selo **Lojista** (se for), item Perfil (`/perfil`) e item Sair (encerra a sessão) |
| Navegação inferior | `nav "Navegação inferior"` fixa no rodapé abaixo de `md`, com os mesmos itens; o `main` ganha `pb-24` para não ficar coberto |
| Itens de navegação | Uma fonte só (`getNavItems(userType)`) para as duas navegações; rota ativa com `aria-current="page"` (`end` no "/") |

### Dashboard

| Bloco | Comportamento |
| --- | --- |
| Saldo | `section` "Saldo disponível" em gradiente `--hero-from` → `--hero-to`, valor em `text-4xl`; botão de olho "Ocultar saldo"/"Mostrar saldo"; oculto mostra `••••••` (`aria-hidden`) e o texto `sr-only` "Saldo oculto" |
| Ações rápidas | `nav "Ações rápidas"`: Transferir (só comum, `/transferir`), Notificações (abre o drawer pelo contexto `NotificationsDrawerProvider`), Perfil (`/perfil`) |
| Resumo do mês | `region "Resumo de {mês}"`: Recebido (`+`, teal) e Enviado (`−`, neutro); barra proporcional `role="img"` com nome "Recebido X% e enviado Y% da movimentação do mês" (fatias somam 100); **Saldo do mês** = recebido − enviado em centavos (`+` teal, `−` neutro, `R$ 0,00`). Mês sem movimento: "Sem movimentação neste mês." e sem barra |
| Movimentações | `region "Últimas movimentações"` com uma seção por **dia local** ("Hoje", "Ontem", "12 de nov.", "31 de dez. de 2025"); cada linha: avatar com iniciais (presente no `welcome_credit`), seta de direção, nome, badge, hora `HH:mm` e valor com sinal |
| Carregando | `DashboardSkeleton` com `role="status"` e texto oculto "Carregando dados da conta…"; skeletons `aria-hidden` no formato final |
| Erro | Inalterado: alerta + "Tentar novamente" |
| Layout | Linha 1: saldo + ações (duas colunas a partir de `md`, mesma altura); linha 2: resumo + movimentações (duas colunas a partir de `lg`); tudo empilhado no celular |

### Animações

| Onde | Como |
| --- | --- |
| Troca de página | `<PageTransition>` no `AppShell`: com View Transitions, `<ViewTransition key={pathname}>` (saída 120 ms, entrada 220 ms subindo 8 px); sem View Transitions, `div` com `key={pathname}` e `animate-in fade-in slide-in-from-bottom-2`; com reduced-motion, fallback sem classe |
| Dashboard | Os quatro blocos entram em cascata (80 ms entre eles); as linhas das movimentações a cada 60 ms, contínuas entre os dias; teto de 360 ms |
| Microinterações | Contador do sino salta (`zoom-in-50`) ao aparecer e a cada mudança de número; dropdown abre/fecha com fade+zoom; barra do resumo anima a largura; ícones das ações rápidas sobem no hover |
| Menos movimento | `@media (prefers-reduced-motion: reduce)` em `index.css`: `animation: none` nos `::view-transition-*` e `0.01ms` em animações/transições CSS (preserva os eventos de fim de animação do Radix); classes de entrada sempre com `motion-safe:` |

### Correção encontrada no review

O estado aberto/fechado do drawer de notificações subiu para um contexto (para a ação rápida abrir o drawer). O provider agora **fecha o drawer quando a sessão termina** (logout ou 401); antes da correção, o drawer reabria sozinho no próximo login.

### Banco de dados

Nenhuma mudança (só front-end).

### Código

| Área | Arquivos principais |
| --- | --- |
| Tokens e movimento | `src/index.css` (`--hero-*`, View Transitions, reduced-motion) · `src/lib/motion.ts` · `src/lib/use-prefers-reduced-motion.ts` |
| Componentes base | `src/components/ui/avatar.tsx` · `skeleton.tsx` · `dropdown-menu.tsx` · `src/lib/initials.ts` |
| Shell | `src/app/app-header.tsx` · `user-menu.tsx` · `bottom-nav.tsx` · `nav-items.ts` · `page-transition.tsx` · `router.tsx` · `providers.tsx` |
| Dashboard | `src/features/dashboard/dashboard-page.tsx` · `balance-card.tsx` · `quick-actions.tsx` · `summary.ts` · `summary-card.tsx` · `group-by-day.ts` · `transaction-list.tsx` · `dashboard-skeleton.tsx` · `src/lib/date.ts` (`formatTime`) |
| Notificações | `src/features/notifications/drawer-context.ts` · `drawer-provider.tsx` · `notifications-drawer.tsx` |

## Critérios de aceite → testes

| Critério | Teste | Tipo |
| --- | --- | --- |
| Texto do herói passa AA nas duas pontas do gradiente (claro e escuro) | `tokens.test.ts` — pares `hero-foreground` / `hero-from`, `hero-to` | unidade |
| CSS desliga animações com reduced-motion | `styles/motion.test.ts` | unidade |
| Iniciais do avatar | `initials.test.ts` | unidade |
| Avatar com fallback; skeleton decorativo e `motion-safe` | `avatar.test.tsx` | componente |
| Deslogado sem navegações nem menu | `app-header.test.tsx` — deslogado | componente |
| Navegações principal e inferior, rota ativa, menu com avatar/e-mail/Perfil/Sair | `app-header.test.tsx` — comum | componente |
| Lojista sem Transferir, selo no menu, Sair encerra a sessão | `app-header.test.tsx` — lojista | componente |
| Troca de página usa fallback e remonta; reduced-motion sem classe; View Transitions sem wrapper | `page-transition.test.tsx` | componente |
| Olho oculta/mostra o saldo; ações rápidas por tipo de usuário | `dashboard-page.test.tsx` | componente |
| Ação rápida Notificações abre o drawer | `dashboard-page.test.tsx` | componente |
| Agrupamento Hoje/Ontem/data (virada de mês e ano), `startIndex` | `group-by-day.test.ts` | unidade |
| Saldo do mês em centavos; fatias somam 100; mês vazio | `summary.test.ts` | unidade |
| Barra acessível, saldo do mês, grupos por dia, skeleton, mês vazio | `dashboard-page.test.tsx` | componente |
| Hora `HH:mm` local | `date.test.ts` | unidade |
| Cascata `motion-safe`, `fill-mode-both`, atrasos crescentes e teto | `lib/motion.test.ts` + `dashboard-page.test.tsx` | unidade / componente |
| Contador do sino anima com `motion-safe` | `notifications-drawer.test.tsx` | componente |
| Drawer fecha quando a sessão termina e não reabre no novo login | `drawer-provider.test.tsx` | componente |
| Fluxos integrados continuam funcionando com o novo shell | `App.test.tsx`, `profile-flow.test.tsx`, `transfer-flow.test.tsx`, `notifications-flow.test.tsx` (só seletores ajustados) | integração (MSW) |

Resultado final: 50 arquivos, 310 testes verdes; lint, Prettier, typecheck e build verdes.

## Fora de escopo / melhorias futuras

- **Goal 12:** página `/extrato` (filtros Todas/Entradas/Saídas) com o atalho "Extrato" e o link "Ver extrato"; transferência com stepper, valor em destaque, sucesso animado e toasts (Sonner).
- 🟡 (review) Barra do resumo com 100%/0%: o `gap-1` deixa um vão de 4 px na ponta.
- Lembrar a escolha "ocultar saldo" entre visitas (hoje volta a mostrar a cada montagem).
- Efeito visual das animações e o alinhamento do layout não têm teste automatizado (jsdom; sem E2E — ADR 0013): verificação manual com `npm run mock` + `npm run dev`.
- Botão Voltar/Avançar do navegador pode não animar (o React pula View Transitions vindas de `popstate`).

## Histórico

- 2026-11-28: entregue via /goal ([#14](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/14))
