# Segurança — LiFin OS

Este documento detalha os controles de segurança implementados no **LiFin OS (v0.2.x)** para autenticação, criptografia de credenciais, isolamento multi-tenant, validação de IA, upload de arquivos e cabeçalhos HTTP.

---

## 1. Política de Segredos e Variáveis de Ambiente

- **Nenhum segredo no repositório**: `.env*` é ignorado pelo `.gitignore`; apenas `.env.example` permanece versionado como referência.
- **Separação estrita cliente vs. servidor**: `DATABASE_URL`, `AUTH_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `*_CLIENT_SECRET`, chaves de IA (`GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` e credenciais de e-mail/bancos **nunca** usam o prefixo `NEXT_PUBLIC_` e são lidas exclusivamente em módulos server-only.
- **Bloqueio de Demo em Produção**: `NEXT_PUBLIC_ALLOW_LOCAL_DEMO` tem padrão `false`, impedindo fallback automático para `localStorage` demo quando não há sessão válida.

---

## 2. Autenticação OAuth 2.0, PKCE e Sessões `httpOnly`

Implementado em `src/lib/server/auth.ts`, `src/lib/server/authPrimitives.ts`, `src/app/api/auth/*` e `src/app/api/oauth/callback/[provider]/route.ts`:

1. **Princípio do menor privilégio**: o login inicial com Google ou Microsoft 365 solicita apenas identidade (`openid email profile`); permissões de calendário, e-mail e tarefas são solicitadas apenas de forma incremental em `/settings/integrations`.
2. **Authorization Code Flow + PKCE (S256)**: `state` aleatório e `code_verifier`/`code_challenge` S256 são armazenados em cookie temporário assinado (`httpOnly`, `SameSite=Lax`, `Secure` em produção, TTL de 15 min) e validados em tempo constante (`timingSafeEqual`) no callback.
3. **Sessões opacas com hash SHA-256**: o cookie de sessão (`__Host-lifin_session` em HTTPS / `lifin_session` em dev HTTP) guarda token aleatório de 256 bits, enquanto o banco (`sessions`) armazena apenas `session_token_hash` (SHA-256).
4. **Proteção contra Open Redirect e Host Mismatch**: `sanitizeNextPath` bloqueia redirecionamentos externos e `resolveRequestOrigin` mantém paridade de `redirect_uri` entre `/start` e `/callback`.

---

## 3. Criptografia `AES-256-GCM` para Tokens OAuth e Chaves BYOK

Implementado em `src/lib/server/crypto.ts`:

- Tokens OAuth de integrações (`access_token`, `refresh_token` de Google Calendar, Gmail, Google Tasks e Microsoft 365) e chaves BYOK de IA são cifrados com **AES-256-GCM** usando chave derivada de `TOKEN_ENCRYPTION_KEY`, envelope versionado (`encryption_key_version`), IV aleatório e **AAD vinculada ao dono e à integração (`"${userId}:${integrationId}"`)**.
- **Serialização por whitelist**: `serializeIntegrationConnection` (`src/lib/server/integrationsHelper.ts`) nunca expõe ciphertexts, IV ou authTag — apenas metadados seguros e o booleano `hasRefreshToken`.
- **Chaves BYOK de IA**: `GET /api/integrations/ai` retorna apenas máscara segura (ex.: `gsk_••••1234`), `supportsVision` e modelo ativo; a chave real só existe em memória no servidor durante a chamada ao provedor.
- **Revogação**: `POST /api/integrations/disconnect/[integrationId]` tenta revogar o token no provedor (*best-effort*), limpa os campos cifrados e marca a conexão como `revoked`.

---

## 4. Isolamento Multi-Tenant, Workspaces e Exclusão de Conta

- **Autorização em toda API**: todos os handlers em `/api/data/*`, `/api/integrations/*`, `/api/workspaces/*`, `/api/banks/*`, `/api/stripe/*`, `/api/billing/*` e `/api/account` exigem `requireSession(request)` e filtram consultas/mutações por `auth.session.userId`.
- **Papéis em Workspaces Business**: operações de equipe (`/api/workspaces/[id]/members`, `/api/workspaces/[id]/invites`) validam associação ativa e privilégios (`owner` / `admin` / `member`).
- **Webhooks Stripe**: `POST /api/stripe/webhook` valida assinatura criptográfica via `stripe.webhooks.constructEvent` com `STRIPE_WEBHOOK_SECRET` antes de alterar `subscriptions`.
- **Exclusão permanente (`DELETE /api/account`)**: exige sessão autenticada, apaga o registro do usuário com cascata em todas as tabelas relacionadas e invalida o cookie de sessão.

---

## 5. Validação Estrita de Ações da IA (Prévia & Desfazer)

O Assistente IA (`/assistant`, `src/lib/assistantActions.ts`, `src/lib/assistantChat.ts`) segue confirmação humana obrigatória:

1. **Whitelist de ações e enums**: todas as propostas (financeiro, rotina e performance) passam por `parseAssistantActions` e `validateAction`, com limites numéricos (`MAX_AMOUNT`) e de tamanho de texto.
2. **Prévia editável + confirmação + Desfazer**: nenhuma alteração é persistida sem confirmação explícita do usuário; após confirmar, a ação pode ser revertida.
3. **Bloqueio preventivo de imagens sem visão**: quando `supportsVision === false`, o upload/paste/drop de imagens é bloqueado antes do envio.

---

## 6. Limites de Upload e Cabeçalhos HTTP (`next.config.ts`)

- **Planilhas `.xlsx`**: máximo de `10 MB`, processadas em Web Worker isolado (`excelParser.worker.ts`).
- **Backups `.json`**: máximo de `10 MB` com validação estrutural rigorosa.
- **Extratos `.ofx` / `.csv`**: parsing estruturado sem envio do arquivo a terceiros (`ofxAdapter.ts`).
- **Imagens no Assistente IA**: apenas `JPEG`, `PNG` ou `WEBP` até `4 MB`.
- **Avatar de perfil**: validação estrita de esquema seguro (`isSafeAvatarSrc`) e limite de tamanho em `PATCH /api/data/preferences`.
- **Cabeçalhos HTTP (`next.config.ts`, `poweredByHeader: false`)**:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(self), microphone=(self), geolocation=()` *(permite microfone/câmera apenas na própria origem para ditado de voz e comprovantes)*
