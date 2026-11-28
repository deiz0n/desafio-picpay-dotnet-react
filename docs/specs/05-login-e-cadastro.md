# 05 — Login, cadastro e bônus inicial de boas-vindas (F4)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/05-login-e-cadastro` · [#8](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/8)
- **Item do roadmap:** F4 — Login e cadastro
- **ADRs:** [0009 — Tailwind v4, shadcn/ui e identidade DuduPay](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) · [0010 — Formulários com React Hook Form e Zod](../adr/0010-formularios-com-react-hook-form-e-zod.md) · [0011 — Estado de servidor com TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front com Vitest, Testing Library e MSW](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md)

## Objetivo

Entregar as telas públicas de Login (`/login`) e Cadastro (`/cadastro`) com React Hook Form + Zod, validação de CPF e CNPJ pelos dígitos verificadores, máscara visual dinâmica, associação acessível de erros (`401`, `409` e `422`) aos campos e exibição de um overlay de boas-vindas anunciando o bônus inicial de **R$ 1.000,00** na página inicial (`/`) logo após o primeiro login pós-cadastro.

## Decisões da entrevista

| Pergunta | Resposta |
| --- | --- |
| Máscara de CPF/CNPJ no Cadastro | Aplicar máscara visual automática (`000.000.000-00` para Comum e `00.000.000/0000-00` para Lojista) no input e limpar pontuação (`\D`) no schema antes de validar e enviar só dígitos para `POST /users` |
| Fluxo pós-cadastro e anúncio do bônus de R$ 1.000,00 | Concluir o cadastro redireciona para `/login` com o e-mail pré-preenchido; após autenticar, a página inicial (`/`) abre um overlay modal anunciando o bônus inicial de `+ R$ 1.000,00` |
| Seletor de tipo de conta | `<fieldset>` + `<legend>` com dois `<input type="radio">` nativos estilizados lado a lado ("Comum (CPF)" e "Lojista (CNPJ)") |

## Comportamento implementado

### Login (`/login` — `LoginPage`)

1. Valida `email` (obrigatório, até 254 caracteres, formato `a@b.c`, normalizado com `trim().toLowerCase()`) e `password` (obrigatória) via `loginSchema`.
2. Campos inválidos recebem `aria-invalid="true"` e `aria-describedby` apontando para o parágrafo de erro correspondente.
3. Envia `POST /auth/login` (`{ auth: false }`):
   - **Sucesso (`200`):** chama `setSession(token, user)`. Se veio do fluxo de cadastro (`state.showWelcomeBonus === true`), navega para `/` preservando `state: { showWelcomeBonus: true }`; caso contrário, navega para `resolveSafeRedirect(state.from)` (ou `/`).
   - **Erro `401 invalid_credentials`:** exibe `role="alert"` com `"E-mail ou senha incorretos."` sem revelar qual dos campos falhou.
   - **Demais erros (`network_error`, `500`):** exibe `role="alert"` com o detalhe do `ApiError`.
4. Quando o usuário chega vindo do cadastro (`state.registeredEmail`), exibe banner `role="status"` (`"Conta criada com sucesso! Entre para continuar."`) e pré-preenche o campo `E-mail`.

### Cadastro (`/cadastro` — `RegisterPage`)

1. Permite escolher entre **Comum (CPF)** e **Lojista (CNPJ)** em um `<fieldset>` acessível; alternar o tipo atualiza rótulo, placeholder, `maxLength` e re-formata os dígitos já preenchidos.
2. `registerSchema` normaliza `name` e `email`, transforma `document` com `stripNonDigits`, valida tamanho de senha (`8..100`), exige `password === confirmPassword` e valida dígitos verificadores de CPF (11 dígitos para `common`) ou CNPJ (14 dígitos para `merchant`).
3. Envia `POST /users` (`{ auth: false }`) com `document` contendo apenas dígitos:
   - **Sucesso (`201`):** redireciona para `/login` com `{ registeredEmail: created.email, showWelcomeBonus: true }`.
   - **Erros `409 email_taken`, `409 document_taken` e `422 validation_error`:** associa cada erro ao campo correspondente via `setError` (`mapServerFieldToFormField` aceita tanto nomes em inglês do contrato quanto nomes em português da `SPEC 02` do backend).

### Overlay de bônus inicial (`WelcomeBonusDialog`)

1. Construído sobre `Dialog` do `radix-ui` (`role="dialog"`, foco preso, fechamento pelo botão `"Começar a usar"` ou pela tecla `Escape`).
2. Renderizado na rota inicial (`/`) somente quando `location.state.showWelcomeBonus === true`. Ao fechar, remove `showWelcomeBonus` do `history.state` (`replace: true`) para não reaparecer ao recarregar a página.

### Banco de dados

Nenhum (consome `POST /auth/login` e `POST /users`).

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| `src/lib/` | `document.ts` (`stripNonDigits`, `formatDocumentMask`), `document.test.ts` |
| `src/features/auth/` | `schemas.ts`, `api.ts`, `login-page.tsx`, `register-page.tsx`, `welcome-bonus-dialog.tsx`, `route-guards.tsx` (`resolveSafeRedirect`) |
| `src/features/auth/*.test.ts(x)` | `schemas.test.ts` (3), `login-page.test.tsx` (4), `register-page.test.tsx` (3), `auth-flow.test.tsx` (2) |
| Rotas e build | `src/app/router.tsx`, `vite.config.ts` (divisão de chunks `vendor`, `forms`, `ui`) |
| Dependências (exatas) | `react-hook-form@7.92.0`, `zod@4.6.7`, `@hookform/resolvers@7.0.9` |

## Critérios de aceite → testes

| Critério | Teste | Tipo |
| --- | --- | --- |
| Máscara progressiva de CPF/CNPJ e extração de dígitos | `document` › `formata CPF e CNPJ progressivamente e extrai apenas dígitos` | unidade |
| `loginSchema` normaliza e-mail e valida campos | `schemas de autenticação` › `loginSchema valida e-mail e presença da senha e normaliza o e-mail` | unidade |
| `registerSchema` valida CPF/CNPJ por tipo, tamanho de campos e confirmação de senha | `schemas de autenticação` › `registerSchema aceita comum com CPF válido…` · `registerSchema aceita lojista com CNPJ válido e rejeita CPF em conta lojista ou confirmação divergente` | unidade |
| Login autentica e volta para `state.from` | `LoginPage` › `autentica com sucesso, grava sessão e redireciona para state.from` | componente |
| `401` exibe mensagem única sem indicar qual campo errou | `LoginPage` › `exibe "E-mail ou senha incorretos." quando a API responde 401 invalid_credentials sem vazar qual campo errou` | componente |
| Erros de login usam `aria-invalid` e `aria-describedby` | `LoginPage` › `exibe erros de validação nos campos com aria-invalid e aria-describedby antes de chamar a API` | componente |
| E-mail pré-preenchido pós-cadastro e repasse do flag de bônus | `LoginPage` › `pré-preenche o e-mail vindo do cadastro e encaminha showWelcomeBonus para / após logar` | componente |
| Cadastro formata máscara, envia só dígitos e leva a `/login` | `RegisterPage` › `aplica máscara de CPF/CNPJ conforme o tipo selecionado, envia apenas dígitos para POST /users e redireciona para /login` | componente |
| Cadastro rejeita CPF inválido e senha divergente no cliente | `RegisterPage` › `rejeita CPF inválido e confirmação de senha divergente no cliente com aria-describedby` | componente |
| Cadastro liga `409` e `422` aos campos certos | `RegisterPage` › `liga 409 email_taken, 409 document_taken e 422 validation_error aos campos correspondentes` | componente |
| Fluxo completo `Cadastro → Login → /` abre o overlay de R$ 1.000,00 e fecha por botão ou `Escape` | `fluxo integrado cadastro -> login -> bônus inicial` (2 testes) | integração |

## Fora de escopo / melhorias futuras

- Substituir a `Showcase` pelo Dashboard real na rota `/` (mantendo o `WelcomeBonusDialog` e o banner de `notice` montados nele) — fatia F5.
- Botão de exibir/ocultar senha nos campos de senha.

## Histórico

- 2026-11-28: entregue via `/goal` ([#8](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/8)).
