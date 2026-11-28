# 07 — Tela de transferência (F6)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/07-tela-de-transferencia` · [#10](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/10)
- **Item do roadmap:** F6 — Transferência
- **ADRs:** [0008 — SPA e rotas](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0009 — Identidade visual](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) · [0010 — Formulários](../adr/0010-formularios-com-react-hook-form-e-zod.md) · [0011 — TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md) · [0017 — Precisão monetária](../adr/0017-dinheiro-em-decimal-e-numeric.md)

## Objetivo

Entregar `/transferir` para usuários comuns, com busca de destinatário, valor, revisão, confirmação e resultado. Após a operação, o dashboard consulta saldo, resumo e movimentações atualizados, mantendo o contrato existente do mock.

## Decisões da entrevista

| Pergunta | Resposta aprovada |
| --- | --- |
| Busca de destinatário | Botão explícito `Buscar destinatário`, por e-mail, CPF ou CNPJ exato; sem busca parcial ou automática |
| Entrada monetária | Aceitar vírgula ou ponto, até duas casas, sem separador de milhares; centavos inteiros internamente |
| Confirmação e resultado | Três etapas na mesma rota: formulário → revisão → resultado; voltar preserva preenchimento; sucesso oferece dashboard ou nova transferência |
| Repetição do envio | Nenhum retry automático do POST; bloquear envio duplicado enquanto pendente |
| Resposta incerta | Orientar consultar o extrato antes de reenviar; consultar novamente os dados do dashboard sem presumir sucesso |

Nenhuma biblioteca ou decisão arquitetural nova. A implementação aplica os ADRs existentes.

## Comportamento implementado

### Acesso e contrato

`/transferir` usa `RequireAuth` e `RequireCommonUser`. Sem sessão, redireciona para `/login` preservando a origem. Lojistas voltam para `/` com o aviso existente. Um `401` durante busca ou envio encerra a sessão pelo cliente HTTP compartilhado.

| Operação | Requisição | Resposta consumida |
| --- | --- | --- |
| Busca | `GET /users?search=<valor codificado>` com Bearer | `200` array de zero ou um `{ id, name, type }` |
| Transferência | `POST /transfer` com Bearer e `{ value, payer, payee }` | `201` `{ id, value, payer, payee, createdAt }` |

Exemplo do POST:

```json
{ "value": 10.5, "payer": 1, "payee": 2 }
```

`payer` vem da sessão autenticada; `payee` vem da busca; `value` é convertido de centavos para reais somente na montagem do corpo. O front não consulta o autorizador externo diretamente.

### Busca e validação

- A busca remove espaços nas extremidades, normaliza e-mail para minúsculas e remove pontuação de documentos. Verifica formato de e-mail ou documento de 11/14 dígitos e codifica o parâmetro com `encodeURIComponent`.
- O hook de busca só é habilitado depois da ação explícita. Apresenta carregamento, resultado, ausência de resultado ou erro com possibilidade de repetir a busca.
- O resultado exibe apenas nome e tipo; o próprio usuário é descartado. Alterar o campo remove o destinatário atual e desativa a consulta anterior. Resposta atrasada não recupera uma seleção antiga.
- O formulário exige valor positivo, com até duas casas. Rejeita notação exponencial, valores não finitos, separador de milhares e valores acima de R$ 9.999.999.999.999,99, limite do `NUMERIC(15,2)` do ADR 0017.
- A conversão forma uma string de centavos pela parte inteira e fração, convertida em inteiro seguro. `0,29` torna-se `29`; não há arredondamento de casas excedentes.
- O saldo suficiente é validado pelo servidor, sem bloquear operações com base em saldo possivelmente antigo do cache.

### Revisão, envio e resultado

1. O formulário só avança depois de encontrar destinatário e validar o valor.
2. A revisão guarda o destinatário e os centavos aprovados naquele momento. Mostra nome, tipo e valor em BRL com sinal `−`, cor neutra e algarismos tabulares.
3. `Voltar e editar` preserva os campos. O POST só ocorre em `Confirmar transferência`.
4. Durante o envio, uma trava síncrona por `ref` impede chamada duplicada e os botões ficam desabilitados. A mutação tem `retry: false` explícito.
5. Sucesso mostra o valor, identificador e data/hora da resposta. A ação de confirmar desaparece; `Nova transferência` limpa formulário, seleção e estado da mutação; `Ver dashboard` retorna para `/`.
6. Erro retorna ao formulário preservando o preenchimento. `errors[].field` igual a `value` ou `payee` é associado ao campo correspondente. Códigos conhecidos também fornecem erro de campo quando `errors` não foi enviado. Destinatário rejeitado exige nova busca.

### Erros

O corpo é Problem Details, conforme [frontend.md](../frontend.md). As mensagens são escolhidas por `code`, não pelo detalhe genérico da resposta.

| Status / `code` | Mensagem principal |
| --- | --- |
| `422 invalid_value` | Informe um valor maior que zero. |
| `422 same_user` | Você não pode transferir para a própria conta. |
| `422 merchant_cannot_send` | Lojistas só podem receber transferências. |
| `422 insufficient_balance` | Saldo insuficiente para esta transferência. |
| `422 validation_error` | Confira os dados informados. |
| `404 user_not_found` | Pagador ou destinatário não encontrado. |
| `403 payer_mismatch` | O pagador não corresponde à sua sessão. Entre novamente. |
| `403 transfer_denied` | Transferência negada pelo autorizador. |
| `503 authorizer_unavailable` | Autorizador indisponível. Tente novamente mais tarde. |
| Rede, `5xx` genérico ou erro inesperado | Não foi possível confirmar o resultado da transferência. Consulte o extrato antes de tentar novamente. |

Outras rejeições `4xx` mostram mensagem genérica para conferir os dados. O `401` segue o tratamento global de sessão.

### Cache e resultado incerto

- Sucesso invalida `['wallets', 'me']` e o prefixo `['transactions', 'me']`, abrangendo resumo e listas com diferentes limites.
- Falha de rede/`5xx` genérico também invalida essas consultas: o servidor pode ter concluído a operação antes da perda da resposta. A tela não afirma sucesso e o POST não é repetido.
- Rejeições conhecidas, inclusive `authorizer_unavailable`, conservam o cache. Nenhum caminho altera saldos de forma otimista.
- O teste integrado observa novas consultas e dados visíveis atualizados ao voltar ao dashboard, mesmo dentro dos 30 segundos de `staleTime`.

### Acessibilidade

Inputs com rótulos e instruções, erros associados por `aria-describedby`/`aria-invalid`, mensagens `status`/`alert`, indicação de `aria-busy` no envio e foco no título ao mudar etapa. Controles nativos e componentes existentes preservam navegação por teclado e foco visível.

### Cliente HTTP compartilhado

O tratamento de cancelamento também verifica `options.signal.aborted`, propagando o erro original em vez de convertê-lo em `network_error`. O teste da busca revelou o caso em que o erro de cancelamento não passava pelo `instanceof DOMException`. O ajuste foi registrado no histórico da [SPEC 04](04-dados-e-sessao.md).

### Banco de dados

Nenhuma migration ou alteração no backend/mock. A persistência e as regras da transferência continuam no mock entregue na [SPEC 03](03-mock-api.md). Os endpoints reais de transferência e autorizador permanecem pendentes no roadmap do backend.

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| Feature | `src/features/transfer/schemas.ts`, `api.ts`, `errors.ts`, `transfer-page.tsx` |
| Testes | `schemas.test.ts`, `api.test.tsx`, `errors.test.ts`, `transfer-page.test.tsx`, `transfer-flow.test.tsx` |
| Integração | `src/app/router.tsx`, `src/features/dashboard/api.ts` (prefixo de queries), `src/shared/api/http-client.ts` (cancelamento) |

## Critérios de aceite → testes

| Critério | Teste / arquivo | Tipo |
| --- | --- | --- |
| Busca normalizada e valores exatos ou rejeitados | `schemas de transferência` (30 testes) — `schemas.test.ts` | unidade |
| Parâmetro exato codificado, Bearer e conversão na borda | `API de transferência` › `busca destinatário por parâmetro exato normalizado e codificado, com Bearer` e `envia centavos em reais somente na borda e preserva payer e payee` | MSW |
| Busca explícita e cancelamento preservado | `API de transferência` › `só consulta após busca explícita e aceita uma lista vazia` e `propaga cancelamento da busca para o cliente HTTP` | MSW |
| Cache após sucesso, sem retry e sem atualização otimista | `API de transferência` › `invalida saldo, resumo e todas as listas após sucesso, preservando outras consultas` e `não repete o POST em 503 e não altera o cache quando a transferência é rejeitada` | hook com MSW |
| Mensagens por código, resultado incerto e campos | `erros de transferência` (15 testes) — `errors.test.ts` | unidade |
| Busca comum/lojista, vazio, erro e nova tentativa | `TransferPage` › busca, validação e revisão — `transfer-page.test.tsx` | componente com MSW |
| Seleção não sobrevive a edição/resposta atrasada | `TransferPage` › `descarta seleção e resposta atrasada quando o usuário altera a busca` | componente com MSW |
| Revisão antes do envio, voltar, resultado e nova operação | `TransferPage` › `busca destinatário, revisa sem enviar, permite voltar e confirma com payer da sessão` | componente com MSW |
| Bloqueio de clique duplicado enquanto pendente | `TransferPage` › `bloqueia cliques repetidos e edição durante o envio e não permite reenviar o sucesso` | componente com MSW |
| Todos os códigos de erro na tela e associação dos campos | `TransferPage` › `mostra mensagem distinta para %s e preserva os dados do formulário` (9 casos) e `associa errors do servidor aos campos value e payee` | componente com MSW |
| Transferência para comum e lojista atualiza saldo, resumo e extrato | `fluxo integrado de transferência` › `transfere para $type e retorna ao dashboard com saldo, resumo e extrato atualizados` (2 casos) | integração de rotas com MSW |
| Negativa preserva dados; resultado incerto permite consulta atual | `fluxo integrado de transferência` › negativa e resultado incerto por rede/servidor (3 testes) | integração de rotas com MSW |
| Guardas e sessão expirada durante busca/envio | `fluxo integrado de transferência` › login obrigatório, lojista e `401` (4 testes) | integração de rotas com MSW |

### Verificação final

- Front: 193 testes em 33 arquivos, incluindo 84 testes da transferência; lint, formatação, tipos e build aprovados.
- Backend: build sem avisos, formatação aprovada, 51 testes unitários e 37 de integração aprovados no Docker do Debian/WSL com SDK .NET 10 em container e artefatos temporários.
- Testes vermelhos confirmados antes das fatias; também confirmados para cancelamento incorretamente convertido em erro de rede e cache antigo após resposta incerta.
- Code review: aprovado; nenhum bloqueante ou melhoria adiada.

## Fora de escopo / melhorias futuras

- Endpoint real de transferência, autorizador, rollback/concorrência e notificações no backend.
- Idempotência no servidor. A trava da página e a ausência de retry não garantem deduplicação entre abas ou novas submissões manuais.
- Perfil editável (F7), drawer de notificações (F8) e container do front (F9).
- Validação visual manual de layout e responsividade. Testes usam jsdom, sem E2E conforme ADR 0013.

## Histórico

- 2026-11-28: entregue via `/goal` ([#10](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/10)). O teste integrado revelou que manter cache fresco em resultado incerto ocultava uma operação potencialmente concluída; a invalidação passou a cobrir esse caso sem repetir o envio.
