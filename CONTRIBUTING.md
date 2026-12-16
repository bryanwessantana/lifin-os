# Guia de Contribuição — LiFin OS

Obrigado pelo interesse em contribuir com o **LiFin OS** (`bryanwessantana/lifin-os`)!

---

## 1. Preparando o Ambiente

1. Faça fork ou clone do repositório e instale as dependências com `npm ci`.
2. Copie `.env.example` para `.env.local` caso queira testar IDs OAuth opcionais.
3. Leia [AGENTS.md](./AGENTS.md) e [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) antes de alterar código de framework ou estado global.

---

## 2. Padrão de Branches e Commits

- Crie sempre uma branch a partir da `main` atualizada:
  - `feat/<descricao-curta>` para novas funcionalidades
  - `fix/<descricao-curta>` para correções de bugs
  - `docs/<descricao-curta>` para documentação e governança
  - `chore/<descricao-curta>` para manutenção, dependências ou CI
- Utilize mensagens de commit claras no formato *Conventional Commits* (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).

---

## 3. Checklist Obrigatório Antes do Pull Request

Execute todos os comandos abaixo localmente e garanta que passam sem erros:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Além disso, verifique:
- Nenhum arquivo `.env*` (exceto `.env.example`), planilha pessoal (`*.xlsx`, `*.xls`, `*.csv`) ou backup local (`*backup*.json`) foi incluído no commit.
- Alterações em `storage.ts`, `jsonBackup.ts`, `excelImporter.ts` ou `assistantActions.ts` mantêm validações de esquema/tamanho e preservam a privacidade dos dados locais.
- A documentação em `docs/` foi atualizada caso haja mudança arquitetural ou de contrato.

Para detalhes sobre o pipeline de CI e homologação, consulte [docs/CI-CD-AND-RELEASE.md](./docs/CI-CD-AND-RELEASE.md).
