# Privacidade e LGPD — LiFin OS

Este documento registra o inventário de dados tratados pelo **LiFin OS (v0.2.x)**, os controles de isolamento e criptografia em produção (PostgreSQL/Neon) e no modo local, o tratamento de arquivos/IA e os mecanismos de atendimento aos direitos do titular conforme a **LGPD (Lei nº 13.709/2018)**.

---

## 1. Documentos Públicos e Transparência

O aplicativo disponibiliza rotas públicas dedicadas e versionadas com navegação por índice:

- **Termos de Uso**: `/termos` (`src/app/termos/page.tsx`)
- **Política de Privacidade**: `/privacidade` (`src/app/privacidade/page.tsx`)
- **Sobre & Transparência Técnica**: `/sobre` (`src/app/sobre/page.tsx`)

---

## 2. Inventário de Dados Tratados

### 2.1. Contas Autenticadas (PostgreSQL / Neon — Padrão em Produção)
Todos os dados de contas autenticadas são persistidos no PostgreSQL (Neon) via Drizzle ORM (`src/db/schema.ts`), estritamente isolados por `user_id` e/ou `workspace_id`:

| Domínio | Tabelas | Exemplos de Dados |
| :--- | :--- | :--- |
| **Identidade & Sessão** | `users`, `accounts`, `sessions` | Nome de exibição, iniciais, e-mail, `avatar_url` (customizado ou `null`), provedor OAuth (`google`/`microsoft`), hash SHA-256 da sessão (`session_token_hash`) |
| **Workspaces (CPF / CNPJ)** | `workspaces`, `workspace_members`, `workspace_invites` | Nome do workspace, tipo (`personal` \| `business`), CNPJ opcional, membros, papéis (`owner`/`admin`/`member`) e convites |
| **Finanças & Metas** | `transactions`, `goals`, `goal_movements`, `monthly_templates`, `bank_connections` | Lançamentos (entradas/saídas), categorias, formas de pagamento, centros de custo (Business), metas financeiras, aportes/resgates e metadados de conexão bancária |
| **Rotina & Performance** | `weekly_tasks`, `daily_habits`, `habit_logs`, `schedule_blocks`, `dated_milestones`, `training_items`, `study_items`, `performance_goals` | Tarefas semanais, hábitos diários, blocos de horário, marcos com data, fichas de treino/estudo, metas de performance e roadmap visual |
| **Preferências & Assinatura** | `user_preferences`, `subscriptions`, `beta_invite_codes` | Idioma (`pt-BR`/`en`), tema, densidade, fuso horário, regras de rotina/finanças, plano contratado e status Stripe/Beta |
| **Integrações & IA (Cifrado)** | `integration_connections` | Status OAuth, escopos concedidos, `access_token_enc`, `refresh_token_enc` e chaves BYOK cifradas em **AES-256-GCM** |

### 2.2. Modo Local / Demo (`localStorage` — Desabilitado em Produção)
Quando habilitado localmente (`NEXT_PUBLIC_ALLOW_LOCAL_DEMO=true`), os dados ficam apenas no navegador sob chaves versionadas e isoladas por *namespace* (`lifin-os:v2:ns:<namespace>:<base>`), sem envio a servidores.

---

## 3. Tratamento de Planilhas, Extratos Bancários e Backups

- **Extratos Bancários `.ofx` / `.csv` (`/settings/banks`)**: o adaptador `src/lib/providers/banking/ofxAdapter.ts` analisa o extrato e deduplica transações sem enviar o arquivo bruto para terceiros. Apenas as transações confirmadas pelo usuário são gravadas no workspace ativo.
- **Planilhas `.xlsx`**: processadas localmente no navegador em Web Worker (`src/workers/excelParser.worker.ts`) com limite rígido de `10 MB`.
- **Backups `.json` (`/settings/data`)**: exportação/importação validada (`MAX_BACKUP_JSON_BYTES = 10 MB`) e endpoint autenticado `POST /api/migration/import-backup` para migração controlada de dados locais para o Neon.
- **Higiene de repositório**: `.gitignore` bloqueia `*.xlsx`, `*.xls`, `*.csv`, `*.ofx`, `*backup*.json` e `.env*`.

---

## 4. Tratamento de Dados no Assistente IA (Texto, Voz e Visão/BYOK)

- **Minimização de contexto**: `POST /api/assistant/chat` monta apenas um resumo financeiro/rotina compacto do mês e semana correntes para responder perguntas e propor ações.
- **Áudio (Microfone)**: o áudio gravado no navegador é enviado via `POST /api/assistant/transcribe` para transcrição na **Groq API (Whisper `whisper-large-v3-turbo`)** e descartado imediatamente após retornar o texto.
- **Imagens de Comprovantes (Visão)**: anexos de imagem (JPEG/PNG/WEBP até `4 MB`) só são aceitos quando o provedor ativo ou fallback/BYOK suporta visão (**Google Gemini**, **Anthropic Claude** ou **OpenRouter**). Quando não há provedor com visão ativo, o envio de imagens é bloqueado no front-end (`supportsVision: false`).
- **Chaves BYOK**: chaves próprias configuradas em `/settings/ai` são cifradas em repouso com **AES-256-GCM** e jamais retornadas em texto puro ao navegador.

---

## 5. Direitos do Titular (LGPD — Art. 18)

O LiFin OS oferece autoatendimento direto para os direitos do titular:

- **Acesso e Confirmação**: consulta integral em `/home`, `/finances`, `/goals`, `/routine`, `/performance` e `/settings`.
- **Retificação**: edição de perfil, foto (inclusive remoção explícita para exibir apenas iniciais), lançamentos, metas e preferências.
- **Portabilidade**: exportação completa em `.json` estruturado em `/settings/data`.
- **Revogação de Consentimento**: desconexão individual ou em lote de integrações OAuth (Google / Microsoft 365) em `/settings/integrations` (com revogação *best-effort* no provedor e limpeza dos tokens cifrados) e remoção de chave BYOK via `DELETE /api/integrations/ai`.
- **Eliminação Definitiva Self-Service (`DELETE /api/account`)**: disponível em `/settings` (*Zona de Perigo*), exigindo confirmação explícita. O endpoint executa remoção em cascata do usuário e de todos os seus dados no PostgreSQL (Neon), revoga a sessão `httpOnly` e limpa o estado local do navegador.
