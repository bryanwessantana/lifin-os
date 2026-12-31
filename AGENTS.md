<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Convenções do Projeto — LiFin OS

Este guia define as regras técnicas obrigatórias para agentes e contribuidores trabalhando no repositório **LiFin OS** (Next.js 16.4.6, React 19, TypeScript, Tailwind CSS v4, Drizzle ORM + Neon PostgreSQL).

---

## 1. Validação Obrigatória Antes de Concluir Qualquer Mudança

Execute sempre os 4 passos na ordem abaixo e corrija todos os erros e warnings antes de finalizar:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

> Em Windows PowerShell 5.1, encadeie com `;` e cheque `$LASTEXITCODE` (não use `&&`).

---

## 2. Internacionalização (i18n — `pt-BR` e `en`)

- Todo texto visível no app autenticado deve respeitar `accountProfile.language` (`'pt-BR'` | `'en'`) usando `t(lang, key)` de `src/lib/i18n.ts` ou ramificação explícita `isEn` quando a string for local ao componente.
- Nomes e abreviações de meses devem usar `getMonthLabel(monthKey, lang)` e `getMonthShortName(monthCode, lang)` de `src/lib/months.ts`.
- Mantenha concordância singular/plural dinâmica e evite rótulos fixos em um único idioma em cabeçalhos, empty states, filtros, tooltips e modais.

---

## 3. Responsividade Mobile (360px–430px) & PWA (iOS / Android)

- **Zero overflow horizontal**: use `min-w-0` em containers flex/grid, `truncate` ou `whitespace-nowrap` controlado e tabelas/gráficos largos dentro de `overflow-x-auto`.
- **Safe areas**: respeite `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` em headers fixos, bottom nav, drawers, toasts e compositores (como `/assistant` e `CommandPalette`).
- **Prevenção de auto-zoom no iOS Safari**: inputs principais no mobile devem usar `text-base md:text-sm` (ou `text-xs` apenas em controles compactos/filtros onde o layout exija encaixe sem corte).
- **Modais e teclado virtual**: overlays devem usar portal (`createPortal(..., document.body)`), `h-dvh`/`max-h-dvh` e, quando houver input no topo em mobile, acompanhar `window.visualViewport` com rolagem interna `min-h-0 flex-1 overflow-y-auto overscroll-contain`.
- **Alinhamento de CTAs mobile**: botões primários de seção/card devem ocupar `w-full justify-center sm:w-auto` em telas `< sm`.
- **Zero emojis na UI**: utilize exclusivamente ícones vetoriais de `lucide-react` ou SVGs próprios em `src/components/ui/BrandLogos.tsx`, com suporte consistente a temas **Light** e **Dark**.

---

## 4. Persistência no Neon (Drizzle ORM), Segurança & Ports/Adapters

- **Schema e Cliente**: mantenha o schema em `src/db/schema.ts` e o cliente server-only em `src/db/index.ts`. Nunca importe `src/db` em componentes `'use client'` nem quebre o build quando `DATABASE_URL` estiver ausente.
- **Isolamento Multi-Tenant**: toda rota em `src/app/api/data/*`, `/api/integrations/*`, `/api/workspaces/*`, `/api/banks/*` e `/api/account` deve chamar `requireSession(request)` e filtrar/vincular explicitamente por `auth.session.userId`.
- **Criptografia de Segredos**: tokens OAuth (`access_token`, `refresh_token`) e chaves BYOK de IA devem ser cifrados com `encryptSecretEnvelope` / `encryptSecret` (`src/lib/server/crypto.ts`, AES-256-GCM com AAD `${userId}:${integrationId}`) e **nunca** retornados em texto puro ao cliente.
- **Ports & Adapters**: integrações externas de cobrança, e-mail e bancos ficam desacopladas em `src/lib/providers/` (`billing/`, `email/`, `banking/`). Provedores de IA ficam em `src/lib/server/aiProviders.ts` e `aiModelRegistry.ts`.
- **Next.js 16 & React 19**:
  - Respeite `cacheComponents: true` (rotas autenticadas dinâmicas em `src/app/(app)` devem preservar a compatibilidade de navegação e não usar APIs bloqueadas).
  - Respeite as regras do React 19 ESLint (`react-hooks/purity`, `react-hooks/set-state-in-effect`) e evite `window.location.assign('/caminho-relativo')` (use `new URL(path, window.location.origin).toString()`).

---

## 5. Segredos e Arquivos Locais (Regra de Ouro)

- **Nunca commite** `.env`, `.env.local`, chaves privadas, planilhas pessoais (`*.xlsx`, `*.xls`, `*.csv`), extratos bancários (`*.ofx`) ou backups (`*backup*.json`).
- Ao adicionar novas variáveis de ambiente, documente apenas o nome e exemplo seguro em `.env.example` (nunca use prefixo `NEXT_PUBLIC_` para segredos).
