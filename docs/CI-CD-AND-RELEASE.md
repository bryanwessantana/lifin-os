# CI/CD e Release — LiFin OS

Este documento define o fluxo de branches em três ambientes (`dev` → `preview` → `main`), regras de proteção, esteira de integração contínua (CI) e checklist de homologação/release do repositório `bryanwessantana/lifin-os`.

---

## 1. Fluxo de Branches e Promoção (`dev` → `preview` → `main`)

O repositório adota três branches permanentes correspondentes aos ambientes de desenvolvimento, homologação e produção. **Não fazer push direto para `dev`, `preview` ou `main`.**

1. **Desenvolvimento (`feat/*`, `fix/*`, `docs/*`, `chore/*` → `dev`)**:
   - Crie a branch de trabalho a partir de `dev` atualizada.
   - Abra Pull Request **exclusivamente para `dev`** (após aprovação e CI verde, o merge integra no ambiente de desenvolvimento).
2. **Promoção para Homologação (`dev` → `preview`)**:
   - Quando o conjunto de entregas em `dev` estiver pronto para validação integrada, abra um Pull Request de `dev` para `preview`.
   - Execute os testes manuais do checklist de homologação no ambiente `preview`.
3. **Promoção para Produção (`preview` → `main`)**:
   - Após validação em `preview`, abra um Pull Request de `preview` para `main`.
   - Após o merge em `main`, crie uma **tag semântica** (ex.: `v1.0.0`) e publique a correspondente **GitHub Release**.

- **Commits**: preferir mensagens claras no padrão *Conventional Commits* (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).

---

## 2. Proteção Recomendada para `dev`, `preview` e `main` no GitHub

Em **Settings → Branches → Branch protection rules** (ou *Rulesets*) para `main`, `preview` e `dev`:

1. **Require a pull request before merging**:
   - Exigir ao menos **1 aprovação** de *Code Owner* (`@bryanwessantana`, configurado em `.github/CODEOWNERS`).
   - Marcar *Dismiss stale pull request approvals when new commits are pushed*.
2. **Require status checks to pass before merging**:
   - Exigir que o job do workflow `.github/workflows/ci.yml` (`Typecheck, Lint, Test & Build`) passe antes do merge.
   - Marcar *Require branches to be up to date before merging*.
3. **Restrict force pushes & deletions**:
   - Bloquear `force push` e deleção das branches `main`, `preview` e `dev`.

---

## 3. Pipeline de CI (`.github/workflows/ci.yml`)

O workflow roda automaticamente em todo `push` e `pull_request` direcionado a `main`, `preview` ou `dev`, executando em sequência:

1. `npm ci` — instalação determinística via `package-lock.json`.
2. `npx tsc --noEmit` — validação estrita de tipos TypeScript.
3. `npm run lint` — verificação de regras ESLint (`eslint-config-next`).
4. `npm test` — execução da suíte de testes unitários (`tsx --test src/lib/*.test.ts`).
5. `npm run build` — build completo de produção (`next build --webpack`).

Além disso, o `.github/dependabot.yml` verifica semanalmente atualizações de dependências `npm` e `github-actions`.

---

## 4. Checklist de Release / Homologação

Antes de promover `dev` → `preview` ou `preview` → `main`:

- [ ] Pipeline de CI verde (`tsc --noEmit`, `lint`, `test`, `build`).
- [ ] Nenhum arquivo sensível (`.env*`, `*.xlsx`, `*backup*.json`) presente no diff.
- [ ] Testes manuais nas rotas críticas (em `preview`):
  - [ ] `/apresentacao` e `/planos` carregam sem erros no console.
  - [ ] `/login` entra em Modo Local/Demo corretamente e `AuthGuard` protege `/(app)`.
  - [ ] `/financeiro`: criação de lançamento, meta e importação `.xlsx` via Web Worker (incluindo arquivo inválido/acima de 10 MB).
  - [ ] `/rotina` e `/performance`: marcação de hábitos/tarefas e cálculo de aderência.
  - [ ] `/configuracoes`: exportação e importação de backup `.json` e troca de plano/add-on `aiCopilot`.
  - [ ] Copiloto IA: geração de prévia, confirmação e *Undo* funcionando sem erros.
- [ ] Verificar cabeçalhos HTTP de segurança em ambiente publicado (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- [ ] Após merge em `main`: criar tag semântica e publicar GitHub Release.
