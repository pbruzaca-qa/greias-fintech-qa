# GRÉIAS — Banco Digital Simulado para Prática de QA Fintech

**Idioma:** **Português (BR)** · [English](./README.md)

[![API Suite (Newman)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/api_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/api_tests.yml)
[![E2E Suite (Playwright)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/e2e_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/e2e_tests.yml)
[![Performance Suite (K6)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/k6_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/k6_tests.yml)

> Ambiente educacional de QA. Todas as contas, credenciais, saldos e transações são 100% fictícios.

Banco digital simulado *full-stack* construído com **Next.js 14 (App Router)**, **React 18**, **TypeScript (strict)**, **Tailwind CSS** e **Route Handlers REST** para prática real de QA manual, exploratório, contratos de API, automação E2E em navegador e testes de performance/carga.

**Ambiente em Produção (Vercel):** [`https://greias-fintech-qa.vercel.app`](https://greias-fintech-qa.vercel.app)

> **Arquitetura de Runtime e Isolamento por Visitante:** Cada visitante opera em um **sandbox isolado** identificado por um cookie estritamente técnico e anônimo (`greias_session`, `HttpOnly`, `SameSite=Lax`, `Secure` em HTTPS, assinado com HMAC-SHA256 via Web Crypto API entre o Edge `src/middleware.ts` e as rotas Node.js `/api/*` — sem necessidade de banner de cookies nem coleta de dados pessoais). Em `NODE_ENV=production`, a variável `GREIAS_SESSION_SECRET` (mínimo de 32 caracteres) é **estritamente obrigatória** e falha de forma fechada se estiver ausente; o segredo determinístico local fica restrito a `development` e `test`. A persistência usa uma camada **Dual-Adapter** (`src/lib/session-store.ts`): **Upstash Redis** (`@upstash/redis`, TTL de 24 horas) com **lock distribuído no Redis** (`SET ... NX PX` + liberação atômica em Lua comparando o token) entre instâncias serverless na Vercel, retornando respostas `HTTP 503` estruturadas se o Redis estiver indisponível ou em contenção, e *fallback* automático para um **repositório em memória com TTL + LRU** (TTL de 24 horas, limite de 1.000 sessões) para desenvolvimento local e esteiras de CI. Toda a aritmética financeira é executada exclusivamente em centavos inteiros.

---

## Capacidades Implementadas

### Core Bancário & SUT
- **Landing Page Oficial (`/`)**: Identidade visual monocromática em obsidiana, marfim e verde-sálvia cirúrgico (`"Banking, stripped to pure precision."`), cartão vetorial `GreiasCardVisual` (`PERSEU B.`, `•••• 4821`, constelação de Perseu) e entradas diretas para os módulos (`01 Instant Transfers`, `02 Smart Card Control`, `03 Live Statement`).
- **Abertura de Conta Digital (`/open-account`, `POST /api/accounts`)**: Validação cliente e servidor (`HTTP 422`), validação de formato de Tax ID (rejeitando padrões de dígitos repetidos como `111.111.111-11`), limites de depósito inicial (`$0.00` a `$100,000.00`), aritmética em centavos inteiros, suporte a `Idempotency-Key` e atalho para a conta padrão `Perseu B.`.
- **Workspace Bancário (`/workspace`)**: Cockpit com abas sincronizadas via *query string* (`?module=overview|transfers|card|statement`), saldo disponível em tempo real e barra de progresso do limite diário de transferências.
- **01 Instant Transfers (`POST /api/transfers/pix`, `POST /api/transfers/wire`)**:
  - Pix (taxa `$0.00`) com chaves `EMAIL`, `TAX_ID` e `EVP` e diretório sandbox de destinatários.
  - Wire (taxa `$2.50` incluída na validação de saldo suficiente).
  - Bloqueio de autotransferência, limites de `$5,000.00` por transação e `$10,000.00` diário cumulativo, proteção por idempotência e comprovantes detalhados.
- **02 Smart Card Control (`/api/card/*`)**:
  - Revelação sob demanda de credenciais (`POST /api/card/credentials`) para que PAN completo e CVV nunca vazem em `GET /api/account`.
  - Bloqueio/Desbloqueio (`PATCH /api/card/status`), ajuste de limite da fatura entre `$100.00` e `$25,000.00` (`PATCH /api/card/limit`), simulador de compras (`POST /api/card/purchase`) registrando tentativas `DECLINED`, e pagamento de fatura usando o saldo em conta (`POST /api/card/pay-invoice`).
- **03 Live Statement (`GET /api/statement`)**: Filtros no servidor (`type`, `status`, `q`), modal acessível de inspeção JSON (`Esc` fecha e devolve o foco) e exportação em CSV/JSON.

### Ferramentas de Prática de QA & Acabamento de Plataforma
- **Cabeçalho Persistente e Barra Utilitária de QA (`SiteHeader` + `QaUtilityBar`)**: Controles no topo disponíveis em todas as rotas com `Reset environment` (`POST /api/reset`), `QA // Study Hub` e `QA // Chaos Monkey` (alternando dinamicamente para `QA // Chaos Active` quando falhas estão habilitadas).
- **QA Study Hub (`StudyHubDrawer`)**: 7 módulos integrados (`01 ABOUT & HOW TO USE`, `02 BUSINESS RULES` com download em 1 clique da **Postman Collection `.json`** cobrindo todas as 13 rotas de API, `03 STUDY TRACKS` com 13 itens de progresso persistidos no `localStorage` em `"greias-lab-study-tracks-v1"`, `04 QA GUIDE`, `05 QA BOARD`, `06 DESIGN SPECS` e `07 LAB COMMS` reagindo dinamicamente ao Chaos Monkey).
- **Chaos Monkey (`GET / PUT /api/chaos`, `ChaosMonkeyDrawer`)**: Chave geral, latência artificial (`0` / `+1500 ms` / `+3500 ms`), `HTTP 500`, `HTTP 504`, `HTTP 429` (`Retry-After: 5`), `Bypass Client Validation`, `Disable Idempotency` (simulação de *race condition*) e modo intencional `Stale Balance UI Desync` para prática de *bug hunting*, todos isolados por sessão de visitante.
- **Identidade Visual, Fontes e Detalhes Editoriais**: Tipografia `.woff2` auto-hospedada via `next/font/local` (`src/app/fonts/`) para builds determinísticos offline/CI, constelação de Perseu em SVG puro no fundo (`ConstellationBackdrop`) e no cartão (`GreiasCardVisual`), página `404` customizada (`src/app/not-found.tsx`) com hooks `data-testid`, e `SiteFooter` minimalista com aviso técnico transparente sobre a sessão.
- **SEO Técnico e Previews Sociais**: `src/app/sitemap.ts`, `src/app/robots.ts` (bloqueando `/api/`) e `src/app/opengraph-image.tsx` (PNG `1200×630` usando `export const runtime = "edge"`).

---

## Suítes Automatizadas & Portões de Qualidade (CI/CD)

Todo Pull Request direcionado à `main` é protegido por **Branch Protection Rules** exigindo branches atualizadas e **4 status checks obrigatórios** (`Vercel`, `api-tests`, `e2e-tests` e `k6-tests`). Cada workflow no GitHub Actions publica um **Execution Summary** editorial em Markdown (`$GITHUB_STEP_SUMMARY`) e preserva os artefatos de execução.

| Suíte | Ferramenta | Escopo e Cobertura | Workflow & Artefato |
| --- | --- | --- | --- |
| **Contratos de API & Chaos** | Newman (`newman@6`) + Postman | Todos os 13 endpoints REST (`tests/postman/greias-api.postman_collection.json`), validação em centavos inteiros, replays idempotentes Pix/Wire, mascaramento PAN/CVV, limites, Chaos Monkey (`500`, `504`, `429` com `Retry-After: 5`) e regressão `BUG-GRE-002` | [`.github/workflows/api_tests.yml`](./.github/workflows/api_tests.yml) (`newman-api-reports`) |
| **E2E em Navegador & Acessibilidade** | Playwright (`@playwright/test`, Chromium) | **8 arquivos spec / 23 testes** (`tests/e2e/`, `workers: 1`): Landing & Reset, Onboarding/KYC, Transferências Pix & Wire, Controle de Cartão & `BUG-GRE-003`, Filtros/Inspetor/Exportações do Extrato, `Esc`/foco no Study Hub, Chaos Monkey (`BUG-GRE-002`, bypass `422`, `Stale Balance`), e **Isolamento de Sessão & Concorrência na Mesma Sessão** (`session-isolation.spec.ts`) | [`.github/workflows/e2e_tests.yml`](./.github/workflows/e2e_tests.yml) (`playwright-e2e-reports`) |
| **Performance & Carga** | Grafana k6 | `tests/k6/smoke.js` (sanidade com 2 VUs) e `tests/k6/load.js` (3 cenários concorrentes/sequenciais: `read_heavy_baseline` 10 VUs, `pix_write_concurrency` 5 VUs com escritas de `$0.01` + validação de replay `200` via `Idempotency-Key`, e `post_write_burst` 20 VUs estressando varreduras `O(n)` no extrato), exigindo `0%` de erros HTTP e SLAs `p95`/`p99` | [`.github/workflows/k6_tests.yml`](./.github/workflows/k6_tests.yml) (`k6-performance-reports`) |

---

## Baseline Verificado em Produção (Vercel)

- **Smoke Cross-device / Locale**: Validado em desktop e mobile (idiomas inglês e português no navegador, incluindo resiliência com tradução manual do Chrome).
- **Chrome DevTools Network (Produção `/`)**: 19 requests, `281 kB` transferidos, `715 kB` em recursos, Finish `1.51 s`, `DOMContentLoaded` `439 ms`, Load `987 ms`.
- **Lighthouse (Produção `/`)**: Performance `100`, Accessibility `95`, Best Practices `100`.

---

## Executando Localmente

> No Windows PowerShell, utilize `npm.cmd` e `npx.cmd` (ex.: `npm.cmd run typecheck`, `npm.cmd run test:e2e`).

### Variáveis de Ambiente
- **Desenvolvimento (`npm run dev`)**: Zero configuração externa necessária (usa o repositório em memória LRU/TTL e um segredo determinístico restrito a `dev`/`test`).
- **Servidor de Produção (`npm run start` / Vercel)**:
  - `GREIAS_SESSION_SECRET` — **Obrigatória** quando `NODE_ENV=production` (mínimo de 32 caracteres; falha fechado com `HTTP 500 SESSION_CONFIGURATION_ERROR` se ausente). Para rodar `npm run start` localmente (Newman / k6), defina em `.env.local` (ignorado pelo Git) ou na sessão do terminal.
  - `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` *(ou `KV_REST_API_URL` e `KV_REST_API_TOKEN`)* — Opcional localmente (*fallback* em memória LRU/TTL); configurado na Vercel (Production/Preview) para persistência compartilhada e lock distribuído entre instâncias serverless.

### 1. Build & Inicialização da Aplicação

```bash
npm install
npm run typecheck
npm run build
npm run dev # Modo desenvolvimento em http://localhost:3000 (zero-config)
# ou (com GREIAS_SESSION_SECRET definido em .env.local ou no terminal):
npm run start # Servidor de produção em http://localhost:3000 (recomendado para K6 / Newman)
```

### 2. Executar Suíte de Contratos de API (Newman)

Com o servidor de produção rodando (`npm run start`):

```bash
npx --yes newman@6 run tests/postman/greias-api.postman_collection.json \
  -e tests/postman/greias-local.postman_environment.json
```

### 3. Executar Suíte E2E (Playwright)

```bash
npx playwright install chromium
npm run test:e2e
# Modos interativos opcionais:
npm run test:e2e:headed
npm run test:e2e:ui
npm run test:e2e:report
```

### 4. Executar Suíte de Performance & Carga (Grafana k6)

Requer o [Grafana k6](https://k6.io/docs/get-started/installation/) instalado localmente (`winget install GrafanaLabs.k6` no Windows) e o servidor de produção rodando (`npm run start`):

```bash
npm run test:k6:smoke # Smoke check de 2 VUs (10s)
npm run test:k6 # Suíte completa de 3 cenários + reports/k6-summary.json
```

---

## Documentação & Artefatos de QA

> A documentação técnica oficial do repositório é mantida em inglês.

- [`QA_PLAYBOOK.md`](./QA_PLAYBOOK.md) — Credenciais seed, superfície REST, fluxo Study Hub / Postman, cenários guiados e visão das suítes automatizadas (EN)
- [`docs/TEST_CATALOG.md`](./docs/TEST_CATALOG.md) — Catálogo formal rastreável de casos de teste (`GRE-001` a `GRE-025`) cobrindo core bancário, Chaos Monkey, regressões de bugs, UX/SEO, isolamento por sessão e concorrência na mesma sessão (EN)
- [`docs/bugs/bugs-log.md`](./docs/bugs/bugs-log.md) — Log de triagem separando defeitos reais (`BUG-GRE-001` a `BUG-GRE-003`) de falhas simuladas pelo Chaos Monkey (EN)
- [`docs/STUDY_LOG.md`](./docs/STUDY_LOG.md) — Diário incremental de decisões arquiteturais, marcos de QA e trade-offs verificados (EN)
- [`LICENSE`](./LICENSE) — Todos os Direitos Reservados (Exposição de Portfólio)
