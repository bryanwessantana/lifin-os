# Segurança — LiFin OS

Este documento detalha as práticas de segurança implementadas no **LiFin OS** e os requisitos obrigatórios para a evolução do sistema para produção multi-usuário (v1).

---

## 1. Política de Segredos e Variáveis de Ambiente

- **Nenhum segredo no repositório**: arquivos `.env*` são ignorados pelo `.gitignore`, mantendo apenas `.env.example` versionado como referência.
- **Estado atual**: as variáveis em `.env.example` (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_MICROSOFT_CLIENT_ID`, `NEXT_PUBLIC_APPLE_SERVICES_ID`) são identificadores públicos opcionais.
- **Regra para chaves privadas**: tokens de API de IA, *client secrets* de OAuth, chaves de banco de dados e segredos de assinatura **nunca** devem usar o prefixo `NEXT_PUBLIC_` e devem permanecer exclusivamente em variáveis de ambiente *server-side*.

---

## 2. Validação Estrita de Ações da IA (Preview & Undo)

O Copiloto IA (`src/lib/assistantActions.ts` e `src/components/assistant/AssistantDrawer.tsx`) segue o princípio de **menor privilégio e confirmação humana**:

1. **Whitelist de tipos e enums**: toda saída de motor de IA (local ou remoto) deve passar por `parseAssistantActions`, que restringe ações a tipos conhecidos (ex.: `transaction.add`, etc.) e valida enums (`PAYMENT_METHODS`, `INCOME_CATEGORIES`, `EXPENSE_CATEGORIES`, `ROUTINE_CATEGORIES`, `PRIORITIES`, `GOAL_STATUSES`, `PLAN_MODES`, `STATUSES`).
2. **Limites numéricos e de texto**: valores monetários são limitados (`MAX_AMOUNT = 10_000_000`) e textos são truncados/validados (`MAX_TEXT = 120`), prevenindo payloads abusivos.
3. **Validação referencial**: `validateAction` verifica se referências (metas, meses, categorias) existem antes de exibir a ação.
4. **Prévia obrigatória + Undo**: nenhuma mutação é aplicada automaticamente; o usuário visualiza a prévia (`previewAction`), confirma explicitamente e pode reverter via pilha de Undo em uma única operação atômica.

---

## 3. Limites de Upload e Parsing Seguro

- **Planilhas `.xlsx` (`src/lib/excelImporter.ts` e `src/lib/excelWorkerClient.ts`)**:
  - Tamanho máximo rígido de `10 MB` (`MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024`), verificado antes da leitura e novamente no parser.
  - Execução isolada em Web Worker (`src/workers/excelParser.worker.ts`) para evitar congelamento da interface.
- **Backups `.json` (`src/lib/jsonBackup.ts`)**:
  - Tamanho máximo de `10 MB` (`MAX_BACKUP_JSON_BYTES = 10 * 1024 * 1024`).
  - Validação estrutural de `schemaVersion`, `app === 'lifin-os'` e campos obrigatórios antes da restauração.

---

## 4. Cabeçalhos HTTP de Segurança (`next.config.ts`)

O arquivo `next.config.ts` configura `poweredByHeader: false` e aplica os seguintes cabeçalhos em todas as rotas (`/(.*)`):

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

> **Nota para produção:** ao publicar em domínio próprio, adicionar `Strict-Transport-Security` (HSTS) e `Content-Security-Policy` (CSP) ajustada às origens permitidas.

---

## 5. Requisitos de OAuth e Sessão `httpOnly` para v1

Na fase atual, o login e os fluxos OAuth (`src/lib/oauth.ts`, `src/lib/authProviders.ts`) operam em modo local/simulado no navegador. Para a v1 em produção:

1. **Authorization Code Flow + PKCE**: executar a troca de código por token exclusivamente no backend (`Route Handlers` / servidor), nunca expondo `client_secret` no cliente.
2. **Cookies de Sessão `httpOnly`**: armazenar sessão autenticada em cookies assinados/criptografados com `httpOnly: true`, `Secure: true`, `SameSite=Lax` (ou `Strict` quando aplicável), substituindo `lifin-os:auth:session:v1` no `localStorage`.
3. **Validação de `state` e `nonce`**: prevenir ataques de CSRF e *replay* no callback OAuth.
4. **Autorização Server-Side**: validar sessão e propriedade (`userId`) em todas as APIs, inclusive na verificação de *entitlements* (`plans.ts`).
