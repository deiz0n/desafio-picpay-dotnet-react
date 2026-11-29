# 10 — Container do front-end no Docker Compose (F9)

- **Status:** done
- **Data:** 2026-11-28
- **Branch / PR:** `feat/10-container-frontend` · [#13](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/13)
- **Item do roadmap:** F9 — Container do front no `docker compose`
- **ADRs:** [0008 — SPA e rotas](../adr/0008-spa-react-vite-typescript-com-react-router.md) · [0013 — Testes do front](../adr/0013-testes-do-front-com-vitest-testing-library-e-msw.md)

## Objetivo

Empacotar a SPA DuduPay em uma imagem Docker multi-stage (build Vite em Node 24 → estáticos servidos por Nginx não-root) e integrá-la como serviço `frontend` no `compose.yaml`, permitindo subir a aplicação de produção com um comando.

## Decisões da entrevista

| Pergunta | Resposta aprovada |
| --- | --- |
| Porta e usuário do container Nginx | `${FRONTEND_PORT:-8080}:8080` usando `nginxinc/nginx-unprivileged:1.27-alpine` (não-root) |
| URL da API (`VITE_API_URL`) | `ARG VITE_API_URL=http://localhost:3000` em build-time, parametrizável via `build.args` no `compose.yaml`; serviço `frontend` independente de `postgres` |
| Configuração Nginx | Fallback SPA (`try_files $uri $uri/ /index.html`), cache `immutable` em `/assets/` (com `=404` para ausentes), `no-cache` em `/index.html`, endpoint `/healthz` (`200 ok`) e cabeçalhos de segurança (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) |
| Prova automatizada | Testes rápidos de contrato no `npm test` + suíte de integração real com Docker em `npm run test:docker` (build, container efêmero, HTTP real e `docker compose config`) |
| ADR novo | Nenhum — alinhado ao plano em `docs/frontend.md` |

## Comportamento implementado

### Build da imagem (`frontend/Dockerfile`)

1. Estágio `builder` (`node:24-alpine`): copia `package.json` e `package-lock.json`, executa `npm ci`, copia o código-fonte filtrado por `frontend/.dockerignore`, recebe `ARG VITE_API_URL=http://localhost:3000` (exposto via `ENV VITE_API_URL=$VITE_API_URL`) e executa `npm run build`.
2. Estágio runtime (`nginxinc/nginx-unprivileged:1.27-alpine`): copia `frontend/nginx.conf` para `/etc/nginx/conf.d/default.conf` e `/app/dist` para `/usr/share/nginx/html`, expondo a porta `8080` sem privilégios de `root`.

### Rotas e cabeçalhos HTTP (`frontend/nginx.conf`)

| Rota | Status | Cabeçalhos / Comportamento |
| --- | --- | --- |
| `GET /` | `200` | `index.html`, `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` |
| `GET /login`, `/transferir`, `/perfil` (rotas SPA) | `200` | Fallback para `/index.html` (`try_files $uri $uri/ /index.html`) com os mesmos cabeçalhos de `index.html` |
| `GET /assets/<arquivo-existente>` | `200` | `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff` |
| `GET /assets/<arquivo-inexistente>` | `404` | Não devolve `index.html` no lugar de JS/CSS ausente |
| `GET /healthz` | `200` | `text/plain`, corpo `ok`, usado pelo `healthcheck` do Compose |

### Docker Compose (`compose.yaml` e `.env.example`)

- Serviço `frontend` (`container_name: dudupay-frontend`) com `build.context: ./frontend`, `args.VITE_API_URL: ${VITE_API_URL:-http://localhost:3000}`, porta `"${FRONTEND_PORT:-8080}:8080"` e `healthcheck` via `wget -qO- http://127.0.0.1:8080/healthz`.
- Sem `depends_on: postgres`, permitindo subir apenas o front (`docker compose up -d frontend`) ou junto com o banco (`docker compose up -d`).
- Variáveis opcionais `FRONTEND_PORT=8080` e `VITE_API_URL=http://localhost:3000` documentadas em `.env.example`.

### Banco de dados

Nenhuma migration ou alteração no serviço `postgres`.

### Código

| Área | Arquivos principais |
| --- | --- |
| Container e Nginx | `frontend/Dockerfile`, `frontend/.dockerignore`, `frontend/nginx.conf` |
| Orquestração | `compose.yaml`, `.env.example` |
| Testes e config | `frontend/docker/container-config.test.ts`, `frontend/docker/container.integration.test.ts`, `frontend/vitest.docker.config.ts`, `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.node.json`, `frontend/eslint.config.js` |

## Critérios de aceite → testes

| Critério | Teste / arquivo | Tipo |
| --- | --- | --- |
| Multi-stage Node 24 + Nginx não-root (`8080`), `.dockerignore`, `nginx.conf` (incluindo headers de segurança), serviço `frontend` em `compose.yaml` e `.env.example` | `configuração do container do front-end` (`4` casos) — `frontend/docker/container-config.test.ts` | unidade (`npm test`) |
| `GET /healthz` responde `200 ok` no container real | `container Docker do front-end (integração real)` › `responde 200 ok em /healthz` — `container.integration.test.ts` | integração Docker (`npm run test:docker`) |
| Raiz `/` e rotas SPA (`/login`, `/transferir`, `/perfil`) servem `index.html` com `no-cache` e headers de segurança | `container Docker do front-end (integração real)` › `serve index.html...` — `container.integration.test.ts` | integração Docker (`npm run test:docker`) |
| Asset em `/assets/` responde `200` com `immutable` + `nosniff`, embute `VITE_API_URL` do build e asset inexistente responde `404` | `container Docker do front-end (integração real)` › `serve assets estáticos...` — `container.integration.test.ts` | integração Docker (`npm run test:docker`) |
| `compose.yaml` válido pelo `docker compose config` com o serviço `frontend` configurado | `container Docker do front-end (integração real)` › `valida compose.yaml...` — `container.integration.test.ts` | integração Docker (`npm run test:docker`) |

### Verificação final

- Front-end: **282 testes em 42 arquivos** no `npm test`, **4/4 testes reais** no `npm run test:docker`, além de `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm run build` aprovados.
- Back-end: `dotnet build backend/Pagamentos.slnx` sem avisos e `51/51` testes unitários verdes (nenhum arquivo do backend alterado).
- Code review (`/code-review develop...HEAD`): **aprovado** (a melhoria `🟡` de cabeçalhos de segurança no `nginx.conf` foi implementada e validada nos testes unitário e Docker antes da SPEC).

## Fora de escopo / melhorias futuras

- Container `Dockerfile` da API C#/.NET no `compose.yaml` (item próprio do roadmap de backend).
- Proxy reverso no Nginx, TLS/HTTPS ou injeção de `VITE_API_URL` em runtime.
- Serviço do mock `json-server` no `compose.yaml`.

## Histórico

- 2026-11-28: entregue via `/goal` ([#13](https://github.com/deiz0n/desafio-picpay-dotnet-react/pull/13)).
