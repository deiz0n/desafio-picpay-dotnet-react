# Specs

Registro do **que foi construído**: uma SPEC por `/goal`, escrita no fim, depois que o código e os testes estão verdes. Descreve o comportamento implementado, o contrato, o banco e a tabela critério de aceite → teste.

Não há mais `spec.md` / `plan.md` / `tasks.md` antes do código (fluxo SDD descontinuado — [ADR 0006](../adr/0006-fluxo-goal-com-testes-embutidos.md)).

## Como nasce

`/goal {objetivo}` → entrevista → fatias com teste primeiro → `/code-review` → **SPEC final** + ADRs → PR para `develop`.

Template: [`.agents/skills/goal/references/spec-template.md`](../../.agents/skills/goal/references/spec-template.md).

## Arquivos

```text
docs/specs/
  01-slug.md
  02-slug.md
```

- `NN` = número sequencial (2 dígitos); igual ao da branch `tipo/NN-slug`.
- Status: `done` ou `superseded by NN` (quando uma SPEC posterior a substitui por completo).

## Regras

- Ajuste em algo já entregue → novo `/goal` que **atualiza a SPEC existente** (comportamento atual + Histórico com o que mudou, o que foi descartado e o PR), em vez de criar outra.
- SPEC e ADR se referenciam mutuamente (campo **ADRs** na SPEC; **Spec de origem** no ADR).
- SPEC que entrega item do [roadmap](../roadmap.md) → atualizar a linha no mesmo PR.

## Índice

| Nº | Título | PR | ADRs |
| --- | --- | --- | --- |
| [01](01-fundacao-frontend.md) | Fundação do front-end (DuduPay) | [#4](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/4) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [02](02-fundacao-backend-cadastro.md) | Fundação do backend e cadastro de usuário | [#5](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/5) | [0016](../adr/0016-sem-tipo-de-usuario-administrador.md), [0017](../adr/0017-dinheiro-em-decimal-e-numeric.md), [0018](../adr/0018-hash-de-senha-com-passwordhasher.md), [0019](../adr/0019-result-e-unidade-de-trabalho-no-domain.md) |
| [03](03-mock-api.md) | Mock da API (json-server + wrapper com regras e seed) | [#6](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/6) | [0012](../adr/0012-mock-da-api-com-json-server-e-wrapper.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md), [0014](../adr/0014-notificacoes-persistidas-com-polling.md) |
| [04](04-dados-e-sessao.md) | Dados e sessão do front-end (HTTP, TanStack Query e rotas) | [#7](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/7) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [05](05-login-e-cadastro.md) | Login, cadastro e bônus inicial de boas-vindas (F4) | [#8](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/8) | [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0010](../adr/0010-formularios-com-react-hook-form-e-zod.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [06](06-layout-e-dashboard.md) | Layout autenticado e dashboard (F5) | [#9](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/9) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [07](07-tela-de-transferencia.md) | Tela de transferência (F6) | [#10](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/10) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0010](../adr/0010-formularios-com-react-hook-form-e-zod.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md), [0017](../adr/0017-dinheiro-em-decimal-e-numeric.md) |
| [08](08-perfil-editavel.md) | Perfil editável (F7) | [#11](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/11) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0010](../adr/0010-formularios-com-react-hook-form-e-zod.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [09](09-notificacoes-com-polling.md) | Drawer de notificações com polling (F8) | [#12](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/12) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0009](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md), [0011](../adr/0011-estado-de-servidor-com-tanstack-query.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md), [0014](../adr/0014-notificacoes-persistidas-com-polling.md), [0017](../adr/0017-dinheiro-em-decimal-e-numeric.md) |
| [10](10-container-frontend.md) | Container do front-end no Docker Compose (F9) | [#13](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/13) | [0008](../adr/0008-spa-react-vite-typescript-com-react-router.md), [0013](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) |
| [11](11-redesign-e-animacoes.md) | Redesign do shell e do dashboard com animações | [#14](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/14) | [0020](../adr/0020-dashboard-denso-no-desktop-e-enxuto-no-celular.md), [0021](../adr/0021-animacoes-com-viewtransition-e-tw-animate-css.md) |
