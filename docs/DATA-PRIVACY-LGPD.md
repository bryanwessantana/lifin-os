# Privacidade e LGPD — LiFin OS

Este documento registra o inventário de dados tratados pelo **LiFin OS** na fase atual (*Local Production-Ready*), os controles de isolamento e portabilidade existentes e os requisitos obrigatórios antes da abertura para ambiente multi-usuário em produção.

---

## 1. Inventário de Dados Tratados Hoje (100% no Navegador)

Na versão atual, **nenhum dado financeiro, de rotina ou de perfil é enviado a servidores próprios do LiFin OS**. Todo o armazenamento ocorre localmente no `window.localStorage` do navegador do usuário, sob o prefixo `lifin-os:`:

| Categoria | Chave (`lifin-os:v2:ns:<ns>:...`) | Exemplos de Dados |
| :--- | :--- | :--- |
| **Sessão de autenticação** | `lifin-os:auth:session:v1` (global) | Modo (`demo` ou `oauth`), nome, e-mail, provedor simulado/configurado |
| **Finanças & Metas** | `finance` | Lançamentos (entradas/saídas), valores, categorias, meios de pagamento, contas fixas, metas e movimentações |
| **Rotina & Performance** | `routine`, `performance` | Blocos de horário semanais, tarefas, hábitos diários, histórico semanal e preferências de metas |
| **Perfil & Preferências** | `profile`, `dashboard`, `ui-dates`, `plan` | Nome de exibição, fuso horário, layout do dashboard, datas selecionadas e plano simulado |
| **Integrações & Backups** | `integrations`, `import-summary`, `backup` | Rascunho de integrações, resumo da última importação `.xlsx` e snapshot `PreActionBackup` |

---

## 2. Isolamento por Sessão (`namespace`)

- A função `getNamespaceFromSession` (`src/lib/storage.ts`) isola os dados por sessão:
  - Sessão demo/local utiliza o namespace `demo`.
  - Sessão `oauth` utiliza o e-mail normalizado como namespace (`lifin-os:v2:ns:<email_normalizado>:<base>`).
- Isso evita mistura acidental de dados entre perfis distintos no mesmo navegador, embora **não substitua controle de acesso criptográfico ou de servidor** (qualquer script/usuário com acesso ao mesmo perfil de navegador pode ler o `localStorage`).

---

## 3. Backups `.json` e Importação `.xlsx`

- **Exportação `.json` (`src/lib/jsonBackup.ts`)**: gera um arquivo `LifeOsJsonBackup` (`schemaVersion: 1`, `app: 'lifin-os'`) contendo dados financeiros, rotina, preferências e perfil parcial. Por conter dados pessoais e financeiros sensíveis, arquivos `*backup*.json` são ignorados pelo `.gitignore` e devem ser armazenados pelo usuário em local seguro.
- **Importação `.json` (`parseJsonBackup`)**: valida `schemaVersion`, campo `app === 'lifin-os'`, limite máximo de `10 MB` (`MAX_BACKUP_JSON_BYTES`) e estrutura antes de aplicar.
- **Importação `.xlsx` (`src/lib/excelImporter.ts` / `excelWorkerClient.ts`)**: processada localmente no navegador via Web Worker com limite de `10 MB` (`MAX_IMPORT_FILE_BYTES`), sem upload para servidores externos. Planilhas `*.xlsx`, `*.xls` e `*.csv` também são bloqueadas no `.gitignore`.

---

## 4. Direitos do Titular (LGPD — Art. 18)

Mesmo em operação local, a aplicação já disponibiliza mecanismos práticos para os principais direitos do titular:

- **Acesso e Confirmação**: todos os dados são visíveis diretamente nas telas `/financeiro`, `/rotina`, `/performance` e `/configuracoes`.
- **Portabilidade**: exportação integral em formato estruturado `.json` via `JsonBackupCard` (`/configuracoes`).
- **Eliminação / Revogação**: limpeza dos dados do namespace local via ferramentas de reset/limpeza do navegador ou remoção das chaves `lifin-os:*` no `localStorage`.

---

## 5. Requisitos Obrigatórios Antes de Multi-Usuário em Produção (v1)

Antes de habilitar contas reais em nuvem e persistência em banco de dados, os seguintes controles são **obrigatórios**:

1. **Base Legal, Termos e Política de Privacidade**: publicar Política de Privacidade clara (finalidade, retenção, compartilhamento e contato do Encarregado/DPO) e registrar consentimento explícito no cadastro.
2. **Autenticação Segura e Isolamento Server-Side**: sessão via cookies `httpOnly` + `Secure` + `SameSite`, com autorização estrita por `user_id` em toda consulta/mutação (nunca confiar em identificadores enviados pelo cliente).
3. **Criptografia em Trânsito e Repouso**: HTTPS obrigatório (TLS 1.2+) e criptografia em repouso no banco de dados e backups.
4. **Minimização e Pseudonimização para IA**: caso o Copiloto IA passe a usar provedores externos de LLM, enviar apenas o contexto mínimo necessário, sem dados identificáveis desnecessários, e documentar o suboperador na Política de Privacidade.
5. **Fluxo Automatizado de Exclusão e Exportação (DSAR)**: endpoint/ação em `/configuracoes` para exportação completa e exclusão definitiva da conta e de todos os registros associados no banco e backups em prazo definido.
6. **Auditoria e Logs Seguros**: registrar eventos críticos (login, alteração de plano, exclusão de conta) sem logar valores financeiros sensíveis ou segredos em texto claro.
