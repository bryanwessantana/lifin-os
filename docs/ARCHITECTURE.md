# Arquitetura — LiFin OS

Este documento descreve a arquitetura atual do **LiFin OS** (fase *Local Production-Ready*), detalhando seus módulos, fluxo de estado, persistência versionada, processamento assíncrono de planilhas, motor de *entitlements* e o roadmap técnico para a v1 com backend.

---

## 1. Visão Geral dos Módulos

A aplicação utiliza o **Next.js App Router** (`src/app/`) organizado em grupos de rotas:

- **`src/app/(app)/`**: área autenticada protegida por `AuthGuard`:
  - `/` (`page.tsx`): Visão Geral configurável (`ConfigurableDashboard`).
  - `/financeiro`: Finanças & Metas (`FinanceDashboard`, transações, contas fixas, metas e importação `.xlsx`).
  - `/rotina`: Rotina Semanal (`RoutineDashboard`, grade em blocos de 30 minutos, tarefas e hábitos).
  - `/performance`: Performance (`PerformanceDashboard`, tabela consolidada de metas e aderência à rotina).
  - `/configuracoes`: Perfil, integrações/OAuth, backup JSON e gerenciamento de plano.
- **`src/app/(auth)/login`**: fluxo de autenticação (`LoginForm`, Modo Local/Demo e OAuth simulado/configurável).
- **`src/app/apresentacao`** e **`src/app/planos`**: rotas públicas com `PublicNavbar` e vitrine SaaS (`PlansShowcase`).

---

## 2. Fluxo de Dados no `LifeOsContext`

O arquivo `src/context/LifeOsContext.tsx` centraliza o estado reativo da aplicação no cliente:

1. **Inicialização por sessão**: ao montar, lê a sessão ativa (`lifin-os:auth:session:v1`) e deriva o *namespace* via `getNamespaceFromSession(session)`.
2. **Hidratação isolada**: carrega `financeData`, `routineData`, `performancePrefs`, `dashboardConfig`, `accountProfile`, `integrationsDraft`, `planSubscription`, `uiDates`, `lastImportSummary` e `preActionBackup` do `localStorage` usando chaves namespaced.
3. **Mutação pura e sincronização**: regras de cálculo e transformação ficam isoladas em `src/lib/` (ex.: `calculations.ts`, `goalSync.ts`, `months.ts`, `routineHistory.ts`, `assistantActions.ts`).
4. **Pilha de Undo e Backup Pré-Ação**: operações compostas — como aplicação de ações do Copiloto IA (`applyAssistantActions`) ou restaurações — registram estado anterior para desfazer e/ou salvam um `PreActionBackup`.

---

## 3. Armazenamento Local Versionado (`lifin-os:v2:ns:*`)

Definido em `src/lib/storage.ts` (`STORAGE_SCHEMA_VERSION = 2`):

- **Formato das chaves**: `lifin-os:v2:ns:<namespace>:<base>` via `getNamespacedKey(base, namespace)`.
  - Em modo demo/local, `<namespace>` é `'demo'`.
  - Em modo `oauth` com e-mail válido, `<namespace>` é o e-mail normalizado (`toLowerCase().replace(/[^a-z0-9@._-]/g, '_')`).
- **Envelope v2**: cada item é salvo como `{ version: 2, updatedAt: string, data: T }`.
- **Validação na leitura**: `readVersioned` exige que `parsed.version <= STORAGE_SCHEMA_VERSION` e que o validador de domínio (`isValidFinanceYearData`, `isValidRoutineWeekData`, etc.) retorne `true`, fazendo fallback seguro caso contrário (inclusive suportando leitura de legado v1 válido).
- **Chaves por namespace**: `finance`, `routine`, `import-summary`, `backup`, `ui-dates`, `dashboard`, `performance`, `profile`, `integrations`, `plan`.
- **Chave global de sessão**: `lifin-os:auth:session:v1`.

---

## 4. Web Worker de Importação `.xlsx`

A importação de planilhas utiliza `exceljs` e evita travar a *main thread*:

1. **`src/lib/excelWorkerClient.ts`** (`parseFinanceWorkbookWithWorker`):
   - Valida o limite de tamanho (`MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024`, 10 MB) antes de ler o `ArrayBuffer`.
   - Instancia `new Worker(new URL('../workers/excelParser.worker.ts', import.meta.url))` e transfere uma cópia do buffer (`[copy]`).
   - Possui *fallback* automático para execução na thread principal (`parseFinanceWorkbook`) caso `Worker` não esteja disponível ou falhe ao inicializar.
2. **`src/workers/excelParser.worker.ts`**:
   - Recebe `{ buffer, fileName }`, executa `parseFinanceWorkbook(buffer, fileName)` de `src/lib/excelImporter.ts` e devolve `{ ok: true, result }` ou `{ ok: false, error }`.
3. **Merge controlado**: o resultado (`ExcelImportResult`) contém `financeData`, `routineData` e `summary` (`ExcelImportSummary`), integrados ao estado via `mergeExcelImportData`.

---

## 5. Motor de Planos e Entitlements (`src/lib/plans.ts`)

Toda a UI (navegação, widgets, busca, captura rápida, rotas e assistente) consulta `getEntitlements()` em vez de verificar o plano diretamente:

- **Planos base (`PlanTier`)**:
  - `finance`: `['finance', 'goals', 'monthPlanning']`
  - `routine`: `['routine', 'performance']`
  - `full`: todos os módulos de Finanças e Rotina & Performance
  - `custom`: seleção granular de `FeatureId` com resolução automática de dependências
- **Add-on (`PlanAddOnId`)**: `aiCopilot` (habilita `aiAssistant`, disponível em todos os `PlanTier`).
- **Dependências (`FEATURE_DEPENDENCIES`)**:
  - `goals` depende de `finance`
  - `monthPlanning` depende de `finance`
  - `performance` depende de `routine`
  - As funções `resolveCustomFeaturesWithDependencies` e `toggleCustomFeatureWithDependencies` garantem consistência ao ativar ou desativar módulos no plano `custom`.
- **Bloqueio de UI**: componentes como `FeatureGate` (`src/components/plans/FeatureGate.tsx`) protegem rotas e seções conforme `entitlements.can(feature)`.

---

## 6. Roadmap Técnico da v1 (Backend & Banco de Dados)

A arquitetura atual foi desenhada para facilitar a transição de *Local Production-Ready* para multi-usuário em produção:

1. **Autenticação & Sessão**: substituir `lifin-os:auth:session:v1` por OAuth 2.0 / OIDC real no servidor com cookies `httpOnly`, `Secure` e `SameSite=Lax` (eliminando tokens no `localStorage`).
2. **Persistência & Multi-tenancy**: migrar os contratos de `src/types/` para banco relacional (ex.: PostgreSQL com isolamento por `user_id` / Row-Level Security) via API routes ou Server Actions autenticadas.
3. **Sync & Migração Local → Nuvem**: oferecer fluxo de importação inicial do estado `lifin-os:v2:ns:*` (ou backup `.json`) ao criar conta na v1.
4. **Entitlements & Billing**: mover `PlanSubscription` para validação *server-side* integrada a gateway de pagamentos e webhooks.
5. **Copiloto IA Remoto**: proxy *server-side* para chamadas a modelos LLM mantendo `parseAssistantActions` e `validateAction` como barreira obrigatória antes de qualquer escrita.
