# LiFin OS

SaaS de **finanças pessoais, metas e rotina semanal** em sincronia, com **assistente IA multimodal**, login via **Google / Microsoft 365** e assinaturas com **Stripe** (14 dias grátis).

🌐 **Produção:** [https://lifin-os.vercel.app](https://lifin-os.vercel.app)

## Stack Tecnológica

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Estilização & Animação:** Tailwind CSS v4 + Framer Motion + Lucide React
- **Banco de Dados:** Neon (PostgreSQL serverless) + Drizzle ORM
- **Autenticação:** OAuth 2.0 (Google e Microsoft 365 / Entra ID) com cookies assinados e PKCE
- **Pagamentos:** Stripe (Checkout com 14 dias grátis, Customer Portal e Webhooks)
- **IA Multimodal:** Groq API (com suporte a Google Gemini, Anthropic Claude e OpenRouter)
- **Planilhas:** ExcelJS em Web Worker (`excelParser.worker.ts`)
- **Testes:** `tsx --test` (`129` testes unitários em `43` suítes)

## Mapa de Rotas

### Site Público
- `/` — Landing page do produto com showcase interativo e tabela de preços
- `/planos` — Vitrine de planos (`Rotina & Performance`, `Apenas Finanças`, `Completo`) e construtor modular sob medida
- `/login` — Autenticação via Google ou Microsoft 365

### Aplicativo SaaS (Autenticado)
- `/home` — Dashboard modular configurável
- `/assistant` — Assistente IA multimodal em tela cheia
- `/finances` — Finanças mensais, metas financeiras e planejamento de meses futuros
- `/routine` — Grade semanal em blocos de 30 min, tarefas e hábitos
- `/goals` & `/performance` — Metas consolidadas e taxa de aderência
- `/settings` — Conta, aparência, regras, dados/backup, integrações OAuth, IA e plano (`/settings/plan`)

*(Redirects permanentes preservam compatibilidade com rotas antigas em português como `/apresentacao`, `/financeiro`, `/rotina`, `/assistente` e `/configuracoes`.)*

## Pré-requisitos e Configuração

- **Node.js:** v20+
- **Gerenciador de pacotes:** `npm` (com `package-lock.json` versionado)

1. Instale as dependências:
   ```bash
   npm ci
   ```

2. Copie o arquivo de exemplo de variáveis de ambiente:
   ```bash
   cp .env.example .env.local
   ```
   
3. Preencha as variáveis em `.env.local`:

    ```env
    DATABASE_URL=""
    DATABASE_URL_UNPOOLED=""
    NEXT_PUBLIC_ALLOW_LOCAL_DEMO="false"
    
    GROQ_API_KEY=""
    
    GOOGLE_CLIENT_ID=""
    GOOGLE_CLIENT_SECRET=""
    MICROSOFT_CLIENT_ID=""
    MICROSOFT_CLIENT_SECRET=""
    MICROSOFT_TENANT_ID="common"
    
    STRIPE_SECRET_KEY=""
    STRIPE_WEBHOOK_SECRET=""
    ```
    
## Comandos Principais

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento em `http://localhost:3000` |
| `npm run db:push` | Aplica o schema Drizzle no banco Neon |
| `npx tsc --noEmit` | Executa a verificação estrita de tipos TypeScript |
| `npm run lint` | Executa o ESLint em todo o projeto |
| `npm test` | Roda a suíte de testes unitários via `tsx --test` |
| `npm run build` | Gera o build de produção |

### Fluxo de Branches e Deploy
- dev — Desenvolvimento contínuo
- preview — Homologação / pré-produção
- main — Produção (única branch que dispara deploy automático na Vercel via Ignored Build Step)

As três branches estão protegidas contra exclusão e force push via Rulesets no GitHub.

## Documentação Técnica e Governança

- [Guia de Contribuição](CONTRIBUTING.md)
- [Política de Segurança](SECURITY.md)
