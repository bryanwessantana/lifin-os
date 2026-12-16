# CI/CD e Release — LiFin OS

Este documento define o fluxo de branches, regras de proteção, esteira de integração contínua (CI) e checklist de homologação/release do repositório `bryanwessantana/lifin-os`.

---

## 1. Fluxo de Branches e Commits

- **`main`**: branch principal, sempre em estado compilável e pronto para deploy. **Não fazer push direto para `main`.**
- **Branches de trabalho**:
  - `feat/<nome-curto>`: novas funcionalidades ou melhorias de produto.
  - `fix/<nome-curto>`: correções de bugs.
  - `docs/<nome-curto>`: atualizações de documentação, governança ou guias.
  - `chore/<nome-curto>`: manutenção de dependências, CI/CD ou configurações.
- **Commits**: preferir mensagens claras no padrão *Conventional Commits* (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).

---

## 2. Proteção Recomendada para a Branch `main` no GitHub

Em **Settings → Branches → Branch protection rules** (ou *Rulesets*) para `main`:

1. **Require a pull request before merging**:
   - Exigir ao menos **1 aprovação** de *Code Owner* (`@bryanwessantana`, configurado em `.github/CODEOWNERS`).
   - Marcar *Dismiss stale pull request approvals when new commits are pushed*.
2. **Require status checks to pass before merging**:
   - Exigir que o job do workflow `.github/workflows/ci.yml` (`CI`) passe antes do merge.
   - Marcar *Require branches to be up to date before merging*.
3. **Restrict force pushes & deletions**:
   - Bloquear `force push` e deleção da branch `main`.

---

## 3. Pipeline de CI (`.github/workflows/ci.yml`)

O workflow roda automaticamente em todo `push` e `pull_request` direcionado à `main`, executando em sequência:

1. `npm ci` — instalação determinística via `package-lock.json`.
2. `npx tsc --noEmit` — validação estrita de tipos TypeScript.
3. `npm run lint` — verificação de regras ESLint (`eslint-config-next`).
4. `npm test` — execução da suíte de testes unitários (`tsx --test src/lib/*.test.ts`).
5. `npm run build` — build completo de produção (`next build --webpack`).

Além disso, o `.github/dependabot.yml` verifica semanalmente atualizações de dependências `npm` e `github-actions`.

---

## 4. Checklist de Release / Homologação

Antes de promover uma versão ou realizar deploy de homologação/produção:

- [ ] Pipeline de CI verde na `main` (`tsc --noEmit`, `lint`, `test`, `build`).
- [ ] Nenhum arquivo sensível (`.env*`, `*.xlsx`, `*backup*.json`) presente no diff.
- [ ] Testes manuais nas rotas críticas:
  - [ ] `/apresentacao` e `/planos` carregam sem erros no console.
  - [ ] `/login` entra em Modo Local/Demo corretamente e `AuthGuard` protege `/(app)`.
  - [ ] `/financeiro`: criação de lançamento, meta e importação `.xlsx` via Web Worker (incluindo arquivo inválido/acima de 10 MB).
  - [ ] `/rotina` e `/performance`: marcação de hábitos/tarefas e cálculo de aderência.
  - [ ] `/configuracoes`: exportação e importação de backup `.json` e troca de plano/add-on `aiCopilot`.
  - [ ] Copiloto IA: geração de prévia, confirmação e *Undo* funcionando sem erros.
- [ ] Verificar cabeçalhos HTTP de segurança em ambiente publicado (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
