# LiFin OS

Plataforma SaaS de **finanças, metas e rotina** para gestão **pessoal (CPF) e empresarial (CNPJ)** em uma única interface web e **PWA instalável (iOS e Android)**.

O LiFin OS unifica **Multi-Workspace (CPF ⇄ CNPJ)**, controle financeiro mensal, reservas/metas com projeção de CDB/CDI, importação bancária (`.ofx`, `.csv` e `.xlsx`), grade semanal, hábitos, roadmap visual, **Assistente IA multimodal** e integrações **Google Workspace / Microsoft 365** com persistência em **PostgreSQL (Neon)** via **Drizzle ORM**.

---

## Sumário

- [Visão Geral dos Módulos](#visão-geral-dos-módulos)
- [Arquitetura](#arquitetura)
- [Estrutura de Pastas](#estrutura-de-pastas)
- [Stack Tecnológica e IA](#stack-tecnológica-e-ia)
- [Mapa de Rotas](#mapa-de-rotas)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Comandos Principais e Testes](#comandos-principais-e-testes)
- [Documentação Técnica e Governança](#documentação-técnica-e-governança)

---

## Visão Geral dos Módulos

- **Multi-Workspace (CPF ⇄ CNPJ)**: alternância rápida entre workspace pessoal e workspaces empresariais com gestão de equipe/assentos (`Owner`, `Admin`, `Member`), convites por e-mail/link e **Centros de Custo / Projetos** nos lançamentos Business.
- **Visão Geral (`/home`)**: painel configurável com KPIs do mês, evolução anual, saúde do orçamento, meios de pagamento, alocação por categoria, onboarding guiado e *Command Palette* (`⌘K`).
- **Finanças & Metas (`/finances` e `/goals`)**: entradas, saídas, contas fixas, formas de pagamento e categorias customizadas, planejamento de meses futuros, reservas com cálculo composto de **CDB / % do CDI + IR regressivo**, importação de planilhas `.xlsx` em Web Worker e importação de extratos bancários **`.ofx` / `.csv`** (`/settings/banks`).
- **Rotina & Performance (`/routine`, `/routine/schedule`, `/routine/milestones`, `/routine/workouts`, `/routine/studies`, `/performance`)**: tarefas semanais com histórico por semana, hábitos diários, grade horária semanal com *drag & drop* e redimensionamento, treinos/estudos, metas de performance, **Roadmap Visual** interativo e evolução trimestral (`Q1–Q4`).
- **Assistente IA Multimodal (`/assistant`)**: chat em tela cheia com contexto real da conta no Neon, organização em pastas/conversas fixadas, lançamentos mensais por período ("Jan–Abr/2027"), ditado por microfone (Whisper), leitura de comprovantes (em provedores com visão) e propostas estruturadas com **prévia → confirmação → Desfazer**.
- **PWA (iOS e Android)**: `manifest.webmanifest`, ícones `192×192`, `512×512` (incluindo `maskable`) e `apple-icon.png` (180×180), suporte a `viewport-fit=cover` e *safe areas*.

---

## Arquitetura

```mermaid
flowchart LR
    Client["Browser / PWA (iOS & Android)"] --> Next["Next.js 16 (App Router + API Routes)"]
    Next --> Services["Camada de Serviços / Ports & Adapters"]

    subgraph Adapters["Ports & Adapters (src/lib/providers & src/lib/server)"]
        Billing["BILLING_PROVIDER (Stripe)"]
        Email["EMAIL_PROVIDER (Console / Microsoft Graph / Gmail)"]
        Bank["BANK_SYNC_PROVIDER (OFX/CSV / Open Finance)"]
        AI["AI Providers (Groq / Gemini / Anthropic / OpenRouter)"]
    end

    Services --> Billing
    Services --> Email
    Services --> Bank
    Services --> AI

    Services --> DB[("Neon PostgreSQL (Drizzle ORM)")]
    Client -. "Cache / Fallback local + Web Worker (.xlsx)" .-> Local["localStorage versionado (v2)"]
```

### Padrões Principais

- **Multi-Workspace (CPF / CNPJ)**: tabelas dedicadas (`workspaces`, `workspace_members`, `workspace_invites`) permitem isolar contextos pessoais e empresariais sem alterar o fluxo padrão de contas individuais.
- **Hidratação Progressiva (`isSessionChecked`)**: o `LifeOsContext` verifica `/api/auth/session` antes de hidratar via `GET /api/data/bootstrap` (Neon Sync), exibindo *skeletons* de página e evitando flashes de estado vazio ou vazamento de dados demo.
- **Cache / Storage Local com Fallback**: `src/lib/storage.ts` mantém persistência local versionada (`lifin-os:v2:ns:*`) isolada por *namespace* para rascunhos/preferências e para o Modo Local/Demo (quando explicitamente habilitado via `NEXT_PUBLIC_ALLOW_LOCAL_DEMO=true`).
- **Web Worker para Planilhas `.xlsx`**: `src/workers/excelParser.worker.ts` (com `exceljs`) processa planilhas de até 10 MB fora da *main thread*, com fallback automático para execução local caso o navegador restrinja *Workers*.
- **Cifragem `AES-256-GCM` para Tokens OAuth e Chaves BYOK**: `src/lib/server/crypto.ts` cifra `access_token`, `refresh_token` e chaves de API BYOK com envelope versionado (`v1`), IV aleatório e *Additional Authenticated Data* (`AAD = "${userId}:${integrationId}"`) antes de gravar em `integration_connections`.

---

## Estrutura de Pastas

```text
.
├── docs/                     # Arquitetura, banco/auth, privacidade (LGPD), segurança e CI/CD
├── public/
│   └── icons/                # Ícones PWA (icon-192.png, icon-512.png) e assets públicos
└── src/
    ├── app/
    │   ├── (app)/            # App SaaS autenticado (/home, /finances, /goals, /routine, /performance, /assistant, /settings/*)
    │   ├── (auth)/           # Login OAuth 2.0 (/login)
    │   ├── api/              # Route Handlers (/api/auth/*, /api/oauth/*, /api/data/*, /api/assistant/*, /api/integrations/*, /api/stripe/*, /api/workspaces/*, /api/account)
    │   ├── planos/           # Vitrine de planos Pessoal (CPF) e Business (CNPJ)
    │   ├── sobre/            # Página institucional e transparência técnica
    │   ├── termos/           # Termos de Uso com índice ativo
    │   ├── privacidade/      # Política de Privacidade (LGPD) com índice ativo
    │   ├── manifest.ts       # Web App Manifest (PWA)
    │   └── page.tsx          # Landing page pública (/)
    ├── components/           # Componentes por domínio (dashboard, finance, routine, performance, assistant, settings, marketing, plans, ui)
    ├── context/
    │   └── LifeOsContext.tsx # Estado global, sincronização Neon/local, i18n, temas e pilha de Undo
    ├── db/
    │   ├── schema.ts         # Schema Drizzle ORM (PostgreSQL / Neon)
    │   └── index.ts          # Cliente @neondatabase/serverless
    ├── lib/
    │   ├── providers/        # Camada Ports & Adapters (billing/, email/, banking/)
    │   ├── server/           # Sessão httpOnly, OAuth/PKCE, AES-256-GCM, IA agnóstica, validadores e mappers
    │   └── *.test.ts         # Suíte de testes unitários (Node test runner + tsx)
    ├── types/                # Contratos TypeScript (finance, routine, performance, dashboard, settings, workspace)
    └── workers/
        └── excelParser.worker.ts # Web Worker de importação .xlsx
```

---

## Stack Tecnológica e IA

- **Framework & Runtime**: Next.js `16.4.6` (App Router, `cacheComponents`, `partialPrefetching`), React `19.3.0`, TypeScript `^5`
- **Estilização & Animações**: Tailwind CSS `4.3.5`, `framer-motion` `^15.0.3`, `lucide-react` `^1.87.0`, `react-day-picker` `^10.0.3`
- **Banco de Dados & ORM**: PostgreSQL (Neon — `@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm`, `drizzle-kit`)
- **Pagamentos & Planilhas**: Stripe SDK (`stripe` `^23.4.0`), `exceljs` `^4.4.0`
- **Stack de IA (Agnóstica de Provedor + Descoberta Dinâmica de Modelos)**:
  - **Texto & Voz (Whisper)**: **Groq** (`whisper-large-v3-turbo` via `POST /api/assistant/transcribe` para gravação real via `MediaRecorder`), além de **Google Gemini**, **Anthropic Claude** e **OpenRouter** para chat estruturado.
  - **Leitura de Imagens (Comprovantes e Notas Fiscais)**: suportada quando o provedor ativo ou um provedor de fallback/BYOK possui modelo de visão disponível (**Google Gemini**, **Anthropic Claude** ou **OpenRouter**). A API `/api/integrations/ai` expõe `supportsVision` para desabilitar preventivamente o anexo de imagem quando apenas texto estiver ativo.
  - **Descoberta de Modelos & Fallback**: `src/lib/server/aiModelRegistry.ts` consulta modelos ativos, mantém cache de 24h por provedor e executa fallback automático em caso de modelo descontinuado (`404`/`decommissioned`).

---

## Mapa de Rotas

### Site Público & Legal
| Rota | Descrição |
| :--- | :--- |
| `/` | Landing page pública do LiFin OS (showcase interativo, Bento Grid, preços CPF/CNPJ e FAQ) |
| `/planos` | Planos Pessoal (CPF), construtor personalizado com recomendador de economia e planos Business (CNPJ) |
| `/sobre` | Visão do produto, stack técnica e transparência sobre IA e privacidade |
| `/termos` | Termos de Uso com navegação lateral ativa |
| `/privacidade` | Política de Privacidade e LGPD com navegação lateral ativa |
| `/login` | Autenticação OAuth 2.0 (Google e Microsoft 365) |

### Aplicativo SaaS (`/(app)`)
| Rota | Descrição |
| :--- | :--- |
| `/home` | Visão Geral configurável, KPIs do mês, gráficos e onboarding inicial |
| `/finances` | Lançamentos, contas fixas, filtros, centros de custo (Business) e importação `.xlsx` |
| `/goals` | Reservas, investimentos e metas financeiras com projeção de CDB / % CDI |
| `/routine` | Foco da semana: tarefas semanais e hábitos diários |
| `/routine/schedule` | Grade horária semanal (blocos de 30 min com *drag & drop* e redimensionamento) |
| `/routine/milestones` | Marcos & Prazos: eventos com data real, em ordem cronológica e com filtro por mês/ano e status (pendente, em andamento, concluído, cancelado) |
| `/routine/workouts` | Planos de treino (`/routine/plans` redireciona para cá) |
| `/routine/studies` | Planos de estudo |
| `/performance` | Metas de performance, Roadmap Visual, consolidação de metas financeiras, aderência da rotina e evolução trimestral (`Q1–Q4`) |
| `/assistant` | Assistente IA em tela cheia (texto, voz, visão condicional, pastas e prévia com Desfazer) |
| `/settings` | Conta & Perfil (avatar persistido no Neon, idioma `PT-BR`/`EN`, fuso horário e exclusão permanente da conta) |
| `/settings/appearance` | Tema (`Light`/`Dark`/`System`), densidade global, widgets e categorias personalizadas |
| `/settings/rules` | Regras financeiras, pesos da rotina, formas de pagamento customizadas e templates de semana |
| `/settings/data` | Exportação/importação de backup `.json` e migração local → Neon |
| `/settings/banks` | Importação de extratos bancários `.ofx` / `.csv` e preparação para Open Finance Brasil |
| `/settings/plan` | Gestão de assinatura (Stripe Checkout/Portal) e resgate de códigos Beta |
| `/settings/team` | Equipe & Assentos do workspace Business (membros, papéis e convites) |
| `/settings/ai` | Configuração do Assistente IA (modo gerenciado vs. BYOK cifrado com AES-256-GCM) |
| `/settings/integrations` | Conexões OAuth 2.0 reais (Google Calendar, Gmail, Google Tasks / Microsoft 365) com renovação em lote |

> **Compatibilidade e LGPD:** rotas antigas em português (`/apresentacao`, `/financeiro`, `/rotina`, `/metas`, `/assistente`, `/configuracoes/*`) redirecionam permanentemente (`308`) para as rotas em inglês via `next.config.ts`. A exclusão permanente e irreversível da conta (LGPD Art. 18) está disponível na interface em `/settings` e via **`DELETE /api/account`** (remoção em cascata no PostgreSQL + revogação da sessão).

---

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` e configure apenas o necessário para seu ambiente. **Nunca commite arquivos `.env*` com segredos reais.**

| Grupo | Variáveis principais (ver `.env.example` completo) |
| :--- | :--- |
| **Aplicação** | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_ALLOW_LOCAL_DEMO` (padrão `false`) |
| **Banco de Dados (Neon)** | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| **Sessão & Criptografia** | `AUTH_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `TOKEN_ENCRYPTION_KEY_VERSION` |
| **OAuth 2.0** | `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `NEXT_PUBLIC_MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` (`APPLE_*` opcionais) |
| **IA (Agnóstico + Voz/Visão)** | `AI_PROVIDER`, `AI_API_KEY`, `AI_DEFAULT_MODEL`, `GROQ_API_KEY`, `GROQ_DEFAULT_MODEL`, `GROQ_VISION_MODEL`, `GEMINI_API_KEY`, `GEMINI_DEFAULT_MODEL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_DEFAULT_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_DEFAULT_MODEL` |
| **Cobrança (Billing Adapter)** | `BILLING_PROVIDER` (padrão `stripe`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` (opcionais) |
| **E-mail (Email Adapter)** | `EMAIL_PROVIDER` (`console` \| `microsoft-graph` \| `gmail`), `ENTERPRISE_CONTACT_EMAIL`, `MICROSOFT_GRAPH_SENDER`, `MICROSOFT_GRAPH_ACCESS_TOKEN`, `GMAIL_ACCESS_TOKEN` |
| **Bancos (Bank Sync Adapter)** | `BANK_SYNC_PROVIDER` (`ofx` \| `open-finance`), `OPEN_FINANCE_CLIENT_ID`, `OPEN_FINANCE_CLIENT_SECRET`, `OPEN_FINANCE_BASE_URL` |
| **Storage de Mídia (opcional)** | `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BASE_URL` |

---

## Comandos Principais e Testes

Requer **Node.js 20+** e `npm` (`npm ci` para instalação determinística).

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento (`next dev --webpack`) em `http://localhost:3000` |
| `npx tsc --noEmit` | Verificação estrita de tipos TypeScript |
| `npm run lint` | Análise estática com ESLint (`eslint-config-next`) |
| `npm test` | Executa a suíte unitária em `src/lib/*.test.ts` (**166 testes em 52 suítes**) |
| `npm run build` | Gera o build de produção (`next build --webpack`) |
| `npm start` | Inicia o servidor de produção após o build |
| `npm run db:generate` | Gera migrations SQL via `drizzle-kit generate` |
| `npm run db:migrate` | Aplica migrations pendentes no PostgreSQL |
| `npm run db:push` | Sincroniza o schema Drizzle diretamente com o banco configurado |
| `npm run db:studio` | Abre o Drizzle Studio para inspeção visual das tabelas |

---

## Documentação Técnica e Governança

- [AGENTS.md](./AGENTS.md) — convenções do projeto, validações obrigatórias e regras do Next.js 16.
- [Arquitetura do Sistema](./docs/ARCHITECTURE.md) — módulos, `LifeOsContext`, Multi-Workspace, Ports & Adapters, IA agnóstica e persistência Neon/local.
- [Banco de Dados e Autenticação](./docs/DATABASE-AND-AUTH-V1.md) — modelagem relacional Drizzle, OAuth 2.0 + PKCE, sessões `httpOnly` e migração `.json`.
- [Privacidade e LGPD](./docs/DATA-PRIVACY-LGPD.md) — inventário de dados, páginas legais, exclusão self-service (`DELETE /api/account`) e tratamento de arquivos/IA.
- [Segurança](./docs/SECURITY.md) — segredos, `AES-256-GCM`, validação de ações da IA, cabeçalhos HTTP e isolamento multi-tenant.
- [CI/CD e Release](./docs/CI-CD-AND-RELEASE.md) — fluxo de branches (`dev` → `preview` → `main`), pipeline CI e checklist de homologação.
- [Guia de Contribuição](./CONTRIBUTING.md) e [Política de Segurança (GitHub)](./SECURITY.md).
