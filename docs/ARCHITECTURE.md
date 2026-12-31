# Arquitetura — LiFin OS

Este documento descreve a arquitetura atual do **LiFin OS (v0.2.x)**, cobrindo a organização de rotas (site público + app SaaS), o modelo **Multi-Workspace (CPF / CNPJ)**, a camada de **Ports & Adapters**, a sincronização com **PostgreSQL (Neon) + Drizzle ORM**, o **Assistente IA multimodal**, o **Web Worker `.xlsx`** e o suporte a **PWA**.

---

## 1. Visão Geral das Rotas (Next.js 16 App Router)

A aplicação utiliza o App Router em `src/app/` com separação clara entre site público e aplicativo autenticado:

- **Site Público & Legal**:
  - `/` (`src/app/page.tsx`): landing page pública do LiFin OS.
  - `/planos`: vitrine de planos Pessoal (CPF), construtor personalizado com recomendador de economia e planos Business (CNPJ) + contato Enterprise.
  - `/sobre`: transparência técnica, stack de IA e arquitetura do produto.
  - `/termos` e `/privacidade`: documentos legais com índice lateral fixo ativo.
- **Autenticação (`src/app/(auth)/login`)**:
  - Login real via **OAuth 2.0 + PKCE** (**Google** e **Microsoft 365**), solicitando apenas escopos mínimos de identidade (`openid email profile`).
  - O Modo Local / Demo permanece desabilitado por padrão (`NEXT_PUBLIC_ALLOW_LOCAL_DEMO=false`).
- **Aplicativo SaaS (`src/app/(app)/`)** — protegido por `AuthGuard`:
  - `/home`: Visão Geral configurável, KPIs, gráficos, onboarding guiado e *Command Palette* (`⌘K`).
  - `/finances`: lançamentos, contas fixas, filtros, centros de custo (Business) e modal de importação `.xlsx`.
  - `/goals`: reservas, investimentos e metas financeiras com cálculo de CDB / % do CDI e IR regressivo.
  - `/routine`, `/routine/schedule`, `/routine/milestones`, `/routine/workouts`, `/routine/studies`: tarefas semanais, hábitos diários, grade semanal em blocos de 30 min, marcos e prazos com data, treinos e estudos.
  - `/performance`: metas de performance, Roadmap Visual, consolidação financeira + rotina e evolução trimestral (`Q1–Q4`).
  - `/assistant`: Assistente IA em tela cheia com pastas, conversas fixadas, áudio (Whisper), visão condicional e prévia → confirmação → Desfazer.
  - `/settings/*`: `Conta & Perfil` (`/settings`), `Aparência` (`/settings/appearance`), `Regras & Metas` (`/settings/rules`), `Dados & Backup` (`/settings/data`), `Contas Bancárias` (`/settings/banks`), `Plano & Assinatura` (`/settings/plan`), `Equipe & Assentos` (`/settings/team`), `IA & Automações` (`/settings/ai`) e `Integrações` (`/settings/integrations`).
- **Compatibilidade**: `next.config.ts` redireciona permanentemente (`308`) todas as rotas legadas em português (`/apresentacao`, `/financeiro`, `/rotina`, `/metas`, `/assistente`, `/configuracoes/*`).

---

## 2. Fluxo de Dados, Hidratação Progressiva e Multi-Workspace

O arquivo `src/context/LifeOsContext.tsx` coordena o estado no cliente com sincronização no servidor:

1. **Verificação de sessão (`isSessionChecked`)**: ao montar, consulta `GET /api/auth/session` (cookie `httpOnly`). Enquanto a sessão e os dados iniciais carregam, as rotas exibem *skeletons* dedicados (`src/components/ui/Skeleton.tsx` e `loading.tsx`) para evitar flash de valores zerados.
2. **Hidratação do Neon (`GET /api/data/bootstrap`)**: em sessões autenticadas, carrega todo o snapshot do usuário (`transactions`, `goals`, `goalMovements`, `weeklyTasks`, `dailyHabits`, `habitLogs`, `scheduleBlocks`, `trainingItems`, `studyItems`, `performanceGoals`, `userPreferences`, `subscription` e `workspaces`) sem misturar com o `localStorage` demo.
3. **Sincronização CRUD**: mutações disparam as rotas REST autenticadas em `src/app/api/data/*` (todas protegidas por `requireSession()` e filtradas por `user_id`) mantendo atualização otimista e pilha de Undo.
4. **Multi-Workspace (CPF ⇄ CNPJ)**:
   - Contas iniciam com um workspace **Pessoal (CPF)** padrão e podem criar workspaces **Business (CNPJ)** via `/api/workspaces`.
   - `WorkspaceSwitcher` permite alternar o contexto ativo; em workspaces Business, ficam disponíveis **Equipe & Assentos** (`/settings/team`, papéis `Owner`, `Admin`, `Member`, convites em `/api/workspaces/[id]/invites`) e o campo/filtro **Projeto / Centro de Custo** nos lançamentos.
5. **Exclusão Self-Service de Conta**: `DELETE /api/account` remove o registro do usuário em `users` (propagando em cascata para todas as tabelas dependentes) e revoga imediatamente o cookie de sessão.

---

## 3. Camada de Ports & Adapters (`src/lib/providers/`)

As integrações externas são desacopladas por interfaces TypeScript puras e fábricas selecionáveis por variável de ambiente:

- **Billing (`src/lib/providers/billing/`, `BILLING_PROVIDER=stripe`)**: interface `BillingProvider` (`createCheckoutSession`, `createPortalSession`, `parseWebhookEvent`) implementada em `stripeAdapter.ts` e consumida por `/api/stripe/checkout`, `/api/stripe/portal` e `/api/stripe/webhook` (além do resgate de códigos Beta em `/api/billing/redeem-code`).
- **E-mail (`src/lib/providers/email/`, `EMAIL_PROVIDER=console|microsoft-graph|gmail`)**: interface `EmailProvider` (`sendEmail`) com adaptadores para Microsoft Graph (`sendMail`), Gmail API (`users.messages.send`) e fallback seguro em `consoleAdapter.ts` (usado em convites de workspace e contato Enterprise `/api/contact/enterprise`).
- **Banking (`src/lib/providers/banking/`, `BANK_SYNC_PROVIDER=ofx|open-finance`)**: interface `BankSyncProvider` com parser local/desacoplado de extratos `.ofx` e `.csv` (`ofxAdapter.ts`, com deduplicação por `FITID`/data/valor/descrição) e `openFinanceStubAdapter.ts` preparado para agregadores Open Finance Brasil (Pluggy / Belvo) junto à tabela `bank_connections`.

---

## 4. Assistente IA Agnóstico, Voz e Visão/BYOK

- **Adaptador unificado (`src/lib/server/aiProviders.ts`)**: abstrai **Groq**, **Google Gemini**, **Anthropic Claude** e **OpenRouter** sob a mesma interface (`listModels`, `verifyKey`, `chatJson`).
- **Descoberta dinâmica e fallback (`src/lib/server/aiModelRegistry.ts`)**: lista modelos de texto/chat e visão ativos com cache de 24h por provedor e executa fallback automático em caso de modelo descontinuado (`404`/`decommissioned`).
- **Voz (Whisper)**: `POST /api/assistant/transcribe` recebe áudio capturado via `MediaRecorder` e transcreve com **Groq Whisper (`whisper-large-v3-turbo`)**.
- **Visão & BYOK**:
  - Chaves BYOK salvas em `/settings/ai` são cifradas com **AES-256-GCM** em `integration_connections` (`integration_id = 'ai'`) e descriptografadas apenas em memória durante a chamada server-side.
  - Leitura de imagens/comprovantes requer provedor com visão disponível (**Gemini**, **Claude** ou **OpenRouter**), com fallback entre provedores configurados. `GET /api/integrations/ai` retorna `supportsVision` para que `/assistant` desabilite o anexo/paste/drop de imagens quando nenhum provedor com visão estiver ativo.
- **Integrações Google / Microsoft (`/settings/integrations`)**: conexões OAuth incrementais (Calendar, Gmail/Outlook, Tasks/To Do) com `access_type=offline`, suporte a reconexão em lote (`/api/integrations/connect/all?provider=google`) e indicador de renovação automática quando há `refresh_token` cifrado no servidor.

---

## 5. Armazenamento Local Versionado (`lifin-os:v2:ns:*`) e Web Worker `.xlsx`

- **Storage local (`src/lib/storage.ts`, `STORAGE_SCHEMA_VERSION = 2`)**: mantém chaves isoladas por *namespace* (`lifin-os:v2:ns:<namespace>:<base>`) com envelope versionado `{ version: 2, updatedAt, data }` e validadores de domínio para fallback/cache e Modo Local/Demo quando habilitado.
- **Web Worker `.xlsx` (`src/lib/excelWorkerClient.ts` + `src/workers/excelParser.worker.ts`)**: valida limite de `10 MB` (`MAX_IMPORT_FILE_BYTES`), transfere o `ArrayBuffer` para o worker (`exceljs`) sem bloquear a UI e possui fallback automático para a *main thread*.

---

## 6. Motor de Planos, Entitlements e PWA

- **Entitlements (`src/lib/plans.ts`)**: toda a UI e APIs consultam `getEntitlements()` (`routine`, `finance`, `full`, `custom` + add-on `aiCopilot`) com resolução automática de dependências (`FEATURE_DEPENDENCIES`) e recomendador de plano mais econômico no construtor personalizado.
- **PWA (`src/app/manifest.ts` + `src/app/layout.tsx`)**: configurado para instalação standalone em iOS e Android com ícones `192×192`, `512×512` (`maskable`), `apple-icon.png`, `themeColor` adaptativo Light/Dark e `viewportFit: 'cover'`.
