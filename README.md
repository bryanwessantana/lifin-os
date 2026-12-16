# LiFin OS

Sistema operacional pessoal modular que integra **Finanças & Metas**, **Rotina & Performance** e **Copiloto IA** em uma única interface web.

> **Estado atual — Local Production-Ready:** a aplicação roda 100% no navegador com persistência local versionada (`localStorage` isolado por *namespace* de sessão), importação de planilhas `.xlsx` em Web Worker, motor de planos/entitlements com dependências entre módulos, backups `.json` validados e vitrine SaaS (`/apresentacao` e `/planos`).

---

## Sumário

- [Visão Geral dos Módulos](#visão-geral-dos-módulos)
- [Arquitetura e Mapa de Diretórios](#arquitetura-e-mapa-de-diretórios)
- [Stack Tecnológica](#stack-tecnológica)
- [Pré-requisitos e Configuração](#pré-requisitos-e-configuração)
- [Comandos Principais](#comandos-principais)
- [Documentação Técnica e Governança](#documentação-técnica-e-governança)

---

## Visão Geral dos Módulos

- **Finanças & Metas (`/financeiro`)**: lançamentos de entradas e saídas, contas fixas mensais, meios de pagamento (`Pix`, `Boleto`, `Débito`, `Crédito`, `VR`, `VT`, `Cofrinho`), metas financeiras com aportes/resgates sincronizados e planejamento de meses futuros (`PlanMonthDialog`).
- **Rotina & Performance (`/rotina` e `/performance`)**: grade semanal em blocos de 30 minutos, tarefas semanais com prioridade, hábitos diários com histórico por semana, metas de performance, taxa de aderência e tabelas consolidadas.
- **Visão Geral Configurável (`/`)**: dashboard modular com widgets arrastáveis/configuráveis, métricas rápidas, alertas de vencimento e *Command Palette*.
- **Copiloto IA (`AssistantDrawer`)**: assistente contextual que propõe ações estruturadas (`ProposedAction[]`) com prévia legível, validação estrita por *whitelist*, confirmação explícita do usuário e suporte a desfazer (*Undo*).
- **Planos & Vitrine SaaS (`/apresentacao`, `/planos`, `/configuracoes`)**: controle de acesso via `getEntitlements()` (`finance`, `routine`, `full`, `custom` e add-on `aiCopilot`), login local/OAuth simulado e exportação/importação de backup `.json` e `.xlsx`.

---

## Arquitetura e Mapa de Diretórios

```text
src/
├── app/
│   ├── (app)/                # Área autenticada (Dashboard, /financeiro, /rotina, /performance, /configuracoes)
│   ├── (auth)/               # Fluxo de autenticação (/login)
│   ├── apresentacao/         # Landing page de apresentação do produto
│   ├── planos/               # Vitrine de planos modulares e add-on de IA
│   ├── globals.css           # Estilos globais e tokens Tailwind CSS v4
│   └── layout.tsx            # Root layout (fontes, metadados e providers)
├── components/               # Componentes de UI reutilizáveis e módulos por domínio
│   ├── assistant/            # Drawer do Copiloto IA com prévia e Undo
│   ├── auth/                 # AuthGuard, LoginForm e ícones de provedores
│   ├── config/               # Backup/Restore JSON
│   ├── dashboard/            # Dashboard configurável, gráficos e widgets
│   ├── finance/              # Importador Excel, metas, transações e planejamento mensal
│   ├── marketing/            # Navbar das rotas públicas
│   ├── metrics/              # Métricas de navegação por rota
│   ├── performance/          # Metas consolidadas e aderência à rotina
│   ├── plans/                # FeatureGate e PlansShowcase
│   ├── routine/              # Grade semanal, hábitos e tarefas
│   ├── settings/             # Navegação de configurações e diálogo OAuth
│   └── ui/                   # Primitivos de interface (Button, Card, Dialog, etc.)
├── context/
│   └── LifeOsContext.tsx     # Estado global, persistência, Undo e orquestração de ações
├── lib/                      # Regras de negócio puras, parsers, storage e testes unitários (*.test.ts)
├── mocks/                    # Dados iniciais de demonstração (finance2026, routine2026)
├── types/                    # Contratos TypeScript de domínio (finance, routine, performance, dashboard, settings)
└── workers/
    └── excelParser.worker.ts # Web Worker dedicado ao parsing de planilhas .xlsx via ExcelJS
```

---

## Stack Tecnológica

- **Framework:** Next.js `16.4.6` (App Router, `cacheComponents`, `partialPrefetching`)
- **UI & Linguagem:** React `19.3.0`, TypeScript `^5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Planilhas:** `exceljs` `^4.4.0` executado em Web Worker (`excelParser.worker.ts`) com fallback seguro
- **Qualidade & Testes:** ESLint `^9` (`eslint-config-next`), `tsc --noEmit`, `tsx --test` (testes nativos Node/TSX em `src/lib/*.test.ts`)

---

## Pré-requisitos e Configuração

- **Node.js:** v20+ (compatível com `@types/node` `^20`)
- **Gerenciador de pacotes:** `npm` (com `package-lock.json` versionado)

1. Instale as dependências:

```bash
npm ci
```

2. (Opcional) Copie o arquivo de exemplo de variáveis de ambiente:

```bash
cp .env.example .env.local
```

Variáveis disponíveis em `.env.example` (todas opcionais; se omitidas, o app utiliza o Modo Local / Demo e simulação OAuth local):

- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
- `NEXT_PUBLIC_MICROSOFT_CLIENT_ID`
- `NEXT_PUBLIC_APPLE_SERVICES_ID`

---

## Comandos Principais

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento (`next dev --webpack`) em `http://localhost:3000` |
| `npx tsc --noEmit` | Executa a verificação estrita de tipos TypeScript |
| `npm run lint` | Executa o ESLint em todo o projeto |
| `npm test` | Roda a suíte de testes unitários em `src/lib/*.test.ts` via `tsx --test` |
| `npm run build` | Gera o build de produção (`next build --webpack`) |
| `npm start` | Sobe o servidor de produção após o build |

> **Nota:** Consulte também [AGENTS.md](./AGENTS.md) para regras específicas desta versão do Next.js antes de alterar código de framework.

---

## Documentação Técnica e Governança

- [Arquitetura do Sistema](./docs/ARCHITECTURE.md) — módulos, `LifeOsContext`, storage `lifin-os:v2:ns:*`, Web Worker `.xlsx`, motor de planos e roadmap da v1.
- [Privacidade e LGPD](./docs/DATA-PRIVACY-LGPD.md) — inventário de dados locais, isolamento por sessão, backups e requisitos pré-produção multi-usuário.
- [Segurança](./docs/SECURITY.md) — segredos, validação de ações da IA, limites de upload, cabeçalhos HTTP e requisitos de OAuth/sessão para v1.
- [CI/CD e Release](./docs/CI-CD-AND-RELEASE.md) — fluxo de branches, proteção da `main`, pipeline CI e checklist de homologação.
- [Guia de Contribuição](./CONTRIBUTING.md) e [Política de Segurança (GitHub)](./SECURITY.md).
