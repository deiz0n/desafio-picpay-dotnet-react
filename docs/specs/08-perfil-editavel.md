# 08 — Perfil editável (F7)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/08-perfil-editavel` · [#11](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/11)
- **Item do roadmap:** F7 — Perfil editável
- **ADRs:** [0008 — SPA e rotas](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0009 — Identidade visual](../adr/0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) · [0010 — Formulários](../adr/0010-formularios-com-react-hook-form-e-zod.md) · [0011 — TanStack Query](../adr/0011-estado-de-servidor-com-tanstack-query.md) · [0013 — Testes do front](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md)

## Objetivo

Entregar `/perfil` para usuários comuns e lojistas editarem nome, e-mail e senha. Os dados salvos atualizam a sessão e o cabeçalho imediatamente; documento e tipo de conta permanecem somente leitura.

## Decisões da entrevista

| Pergunta | Resposta aprovada |
| --- | --- |
| Organização dos campos | Dois formulários independentes: dados pessoais e troca de senha |
| Atualização de dados pessoais | Enviar somente nome/e-mail efetivamente alterados após normalização; evitar PATCH sem mudanças |
| Troca de senha | Exigir senha atual, nova senha e confirmação; enviar apenas atual/nova e limpar os três campos após sucesso |
| Sessão após salvar | Atualizar com a resposta pública, manter a sessão e refletir o nome no cabeçalho |
| Envios concorrentes | Bloquear os dois formulários enquanto uma requisição está pendente; não repetir PATCH automaticamente |
| Documento e tipo | Exibir somente leitura, com máscara de CPF/CNPJ, sem enviá-los no PATCH |

Nenhuma decisão arquitetural ou dependência nova. O mock e os contratos existentes foram mantidos.

## Comportamento implementado

### Acesso e dados iniciais

- `ProfilePage` substitui o placeholder de `/perfil` dentro de `RequireAuth`. Comuns e lojistas têm acesso.
- Os dados vêm do usuário já carregado por `AuthProvider`; a página não cria outra fonte de dados para o perfil.
- Documento formatado e tipo (`Comum`/`Lojista`) são inputs somente leitura, disponíveis para seleção/cópia.
- Sem sessão, a guarda redireciona para `/login` com a origem `/perfil`. Um `401` em qualquer uma das operações encerra a sessão pelo cliente HTTP existente.

### Contrato

```http
PATCH /users/me
Authorization: Bearer <token>
Content-Type: application/json
```

Dados pessoais enviam apenas campos alterados, por exemplo:

```json
{ "name": "Ana Paula Souza" }
```

Troca de senha envia uma operação separada:

```json
{ "currentPassword": "<senha atual>", "password": "<nova senha>" }
```

| Situação | Resposta | Tratamento na página |
| --- | --- | --- |
| Sucesso | `200` `{ id, name, email, document, type }` | Atualizar sessão/cache e mostrar confirmação no formulário correspondente |
| E-mail em uso | `409 email_taken` em Problem Details | Associar erro ao e-mail |
| Senha atual incorreta | `422 invalid_current_password` em Problem Details | Associar erro à senha atual |
| Validação | `422 validation_error` com `errors[]` | Associar erros aos campos da operação |
| Sessão inválida | `401` | Encerrar sessão e redirecionar ao login |
| Rede, `500` ou erro inesperado | Erro geral | Informar que não foi possível confirmar o salvamento, sem exibir sucesso nem afirmar que o servidor não salvou |

### Dados pessoais

1. Nome e e-mail são preenchidos com a sessão atual.
2. Nome é obrigatório após `trim`, com até 100 caracteres. E-mail recebe `trim`/minúsculas, validação de formato e limite de 254 caracteres.
3. O botão de salvar fica desabilitado quando não há alteração efetiva, inclusive mudanças apenas de espaços ou caixa do e-mail.
4. O construtor do PATCH compara os dados normalizados com a sessão e seleciona somente `name`/`email` alterados. Campos de senha e somente leitura não fazem parte da operação.
5. Após sucesso, o formulário adota a resposta normalizada como valores de referência e mostra `Dados atualizados com sucesso.`. O rascunho do formulário de senha permanece intacto.

### Troca de senha

1. Senha atual obrigatória, nova senha de 8 a 100 caracteres e confirmação correspondente. As senhas não recebem `trim`.
2. A validação independe dos campos de nome/e-mail e o corpo contém somente `currentPassword`/`password`.
3. Após sucesso, mostra `Senha alterada com sucesso.`, limpa os três campos de senha e mantém a sessão. O rascunho dos dados pessoais permanece intacto.
4. A confirmação nunca é enviada ao servidor.

### Sessão, cache e concorrência

- A API reconstrói a resposta com apenas os campos públicos de `AuthUser`; propriedades adicionais não são repassadas à sessão.
- `useUpdateProfileMutation` usa `AuthProvider.updateUser` após sucesso, atualizando o usuário em memória e a query `['auth', 'me', token]`, sem GET adicional para dados que já vieram na resposta.
- O callback verifica token atual e identidade da conta. Resposta atrasada após logout ou troca de conta não restaura os dados antigos.
- A página tem uma trava síncrona por `ref` e estado ocupado. Os dois fieldsets ficam desabilitados durante qualquer envio.
- As mutações usam `scope.id = 'profile-update'` para execução em sequência, `retry: false` e `gcTime: 0`. A página reseta o estado da mutação ao finalizar, permitindo a remoção de mutações inativas.
- Senhas não são gravadas na sessão, URL, localStorage ou logs. Os campos de senha são limpos no sucesso e descartados ao desmontar o formulário.
- Os formulários têm chaves por usuário para descartar rascunhos ao trocar de conta.

### Erros e acessibilidade

- `email_taken`, `invalid_current_password` e `validation_error` têm mensagens próprias.
- `errors[].field` é associado apenas aos campos do formulário correspondente, com suporte aos nomes do contrato e aliases de nome/senha em português. Códigos conhecidos têm associação de campo mesmo sem `errors[]`.
- Falhas mantêm os dados digitados para correção, preservam a sessão/cache até confirmação do servidor e não repetem o PATCH automaticamente. `401` é a exceção: encerra a sessão.
- Formulários nomeados, títulos, rótulos, `autoComplete`, `aria-invalid`/`aria-describedby`, `aria-busy` e mensagens `status`/`alert`. Controles usam os componentes existentes e navegação nativa por teclado.

### Banco de dados e mock

Nenhuma migration ou alteração no backend ou nos handlers do mock. O `PATCH /users/me` já persiste no JSON conforme a [SPEC 03](03-mock-api.md).

O teste existente do mock foi ampliado para consultar o arquivo salvo, reler o usuário pela API, aceitar login com a nova senha e rejeitar a antiga. Os testes da tela usam MSW; a persistência física é comprovada pelo teste do servidor mock real, com arquivo temporário isolado.

### Código

| Local (`frontend/`) | Arquivos principais |
| --- | --- |
| Validação e requisições | `src/features/profile/schemas.ts`, `payloads.ts`, `api.ts`, `errors.ts`, `types.ts` |
| Página e formulários | `profile-page.tsx`, `personal-details-form.tsx`, `password-change-form.tsx`, `profile-field.tsx` |
| Testes da feature | `schemas.test.ts`, `api.test.tsx`, `profile-page.test.tsx`, `profile-flow.test.tsx` |
| Integração | `src/app/router.tsx`, `mock/users.test.ts` (asserts adicionais de persistência) |

## Critérios de aceite → testes

| Critério | Teste / arquivo | Tipo |
| --- | --- | --- |
| Normalização, limites e validações independentes | `validações do perfil` — `schemas.test.ts` | unidade |
| PATCH parcial, sem mudanças e confirmação excluída | `PATCH parcial do perfil` — `schemas.test.ts` | unidade |
| Bearer, campos permitidos e resposta pública | `API do perfil` › envio parcial, troca de senha e atualização de sessão — `api.test.tsx` | hook/HTTP com MSW |
| Sem retry, serialização e sessão protegida após logout/troca de conta | `API do perfil` › erros, serialização e resposta atrasada — `api.test.tsx` | hook com MSW |
| Comum/lojista com documento e tipo somente leitura | `ProfilePage` › `preenche os dados de $typeLabel e mantém documento/tipo somente leitura` (2 casos) | componente com MSW |
| Somente alterações efetivas e validação antes do PATCH | `ProfilePage` › nome/e-mail, sem alterações e campos inválidos — `profile-page.test.tsx` | componente com MSW |
| Independência e preservação dos rascunhos | `ProfilePage` › troca de senha com dados pessoais inválidos e salvamento com senha incompleta (2 testes) | componente com MSW |
| Limpeza de senhas e bloqueio de clique duplicado | `ProfilePage` › troca de senha e bloqueio dos formulários nas duas operações | componente com MSW |
| Erros 409/422 associados e rede/500 sem falso sucesso | `ProfilePage` › códigos e falhas gerais (8 casos) | componente com MSW |
| Cabeçalho atualizado, revisita e sessão recarregada | `fluxo integrado do perfil` › `salva o perfil $type, atualiza o cabeçalho e recupera os dados ao revisitar e recarregar a sessão` (2 casos) | integração de rotas com MSW |
| Nova senha aceita, antiga rejeitada e retorno ao perfil | `fluxo integrado do perfil` › `troca a senha mantendo a sessão e, após sair, autentica com a nova senha e retorna ao perfil` | integração de rotas com MSW |
| Login obrigatório e `401` nas duas operações | `router e guardas de rota` e `fluxo integrado do perfil` › expiração de sessão (2 casos) | integração de rotas com MSW |
| Persistência física e credenciais atualizadas no mock | `PATCH /users/me atualiza nome, e-mail e senha (exigindo currentPassword correta) e persiste no banco` — `mock/users.test.ts` | integração do mock, valida arquivo JSON e API |

### Verificação final

- Front: 247 testes em 37 arquivos, incluindo 54 novos testes de perfil (18 de validação/payload, 12 de API/hook, 19 de página e 5 de fluxo integrado).
- Lint, formatação, tipos e build do front aprovados.
- Backend: build sem avisos, formatação aprovada e 88 testes verdes (51 unitários e 37 integração), executados no Docker do Debian/WSL com SDK .NET 10 em container e artefatos temporários.
- Vermelho confirmado antes de implementar as fatias; nenhum teste removido ou afrouxado.
- Code review: aprovado, sem bloqueantes ou melhorias adiadas.

## Fora de escopo / melhorias futuras

- Backend real de perfil, revogação de tokens e autenticação real.
- Edição de documento/tipo, avatar e exclusão de conta.
- Drawer de notificações (F8) e container do front (F9).
- Validação visual manual de layout e responsividade. Testes usam jsdom, sem E2E conforme ADR 0013.

## Histórico

- 2026-11-28: entregue via `/goal` ([#11](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/11)). Formulários mantidos independentes para preservar rascunhos e limitar cada PATCH à operação escolhida.
