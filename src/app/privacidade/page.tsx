import type { Metadata } from 'next';
import Link from 'next/link';
import {
  LegalPageShell,
  LegalSection,
  type LegalTocItem,
} from '@/components/marketing/LegalPageShell';

export const metadata: Metadata = {
  title: 'Política de Privacidade',
  description:
    'Como o LiFin OS coleta, protege e trata seus dados financeiros, comprovantes, áudios enviados à IA e tokens OAuth em conformidade com a LGPD.',
};

const TOC: LegalTocItem[] = [
  { id: 'lgpd', label: '1. Compromisso com a LGPD' },
  { id: 'dados-coletados', label: '2. Quais dados tratamos' },
  { id: 'ia-multimodal', label: '3. Fotos, áudios e IA' },
  { id: 'oauth-seguranca', label: '4. Tokens OAuth e criptografia' },
  { id: 'suboperadores', label: '5. Infraestrutura e parceiros' },
  { id: 'cookies', label: '6. Cookies e sessão segura' },
  { id: 'retencao-direitos', label: '7. Exportação e exclusão (LGPD)' },
  { id: 'encarregado', label: '8. Contato e DPO' },
];

export default function PrivacidadePage() {
  return (
    <LegalPageShell
      eyebrow="Privacidade & LGPD"
      title="Política de Privacidade"
      subtitle="Transparência total sobre como protegemos seus dados financeiros, fotos de comprovantes, gravações de voz e conexões Google e Microsoft 365 conforme a Lei nº 13.709/2018 (LGPD)."
      updatedAt="Dezembro de 2026"
      icon="privacy"
      toc={TOC}
      siblingHref="/termos"
      siblingLabel="Termos de Uso"
    >
      <LegalSection id="lgpd" number="01" title="Compromisso com a LGPD e bases legais">
        <p>
          O <strong>LiFin OS</strong> trata dados pessoais em estrita conformidade com a{' '}
          <strong>Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD)</strong>.
          Nosso modelo de negócio é baseado em assinaturas SaaS: <strong>não vendemos seus dados</strong>,
          não exibimos anúncios direcionados com base no seu comportamento financeiro e aplicamos o
          princípio do menor privilégio em todas as integrações.
        </p>
        <p>
          O tratamento ocorre com fundamento na <strong>execução de contrato</strong> (prestação dos
          recursos do LiFin OS), no <strong>consentimento explícito</strong> (conexão opcional de
          integrações de agenda/e-mail/tarefas e envio de mídia à IA) e no{' '}
          <strong>cumprimento de obrigação legal</strong> (faturamento e registros fiscais).
        </p>
      </LegalSection>

      <LegalSection id="dados-coletados" number="02" title="Quais dados coletamos e armazenamos">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Dados de identidade (OAuth):</strong> nome de exibição, endereço de e-mail,
            foto de perfil e identificador único fornecidos pelo Google ou Microsoft 365. Não
            armazenamos senhas.
          </li>
          <li>
            <strong>Dados financeiros e patrimoniais:</strong> lançamentos de entradas e saídas,
            categorias, formas de pagamento, contas fixas, metas financeiras, aportes, templates e
            extratos importados (planilhas <code>.xlsx</code> ou arquivos <code>.ofx</code>).
          </li>
          <li>
            <strong>Dados de rotina e performance:</strong> tarefas semanais, hábitos diários,
            grade horária, treinos, estudos, metas de performance e preferências de interface.
          </li>
          <li>
            <strong>Dados de assinatura e cobrança:</strong> plano ativo, ciclo de cobrança,
            status do período de teste e identificadores técnicos de cliente/assinatura no Stripe.
            Dados sensíveis de cartão de crédito nunca transitam nem são gravados nos servidores do
            LiFin OS.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="ia-multimodal" number="03" title="Fotos de comprovantes, áudios e processamento por IA">
        <p>
          Quando você envia uma mensagem, anexa uma <strong>foto de comprovante/compra</strong> ou
          usa o <strong>microfone</strong> no Assistente IA ou no Smart Quick Add:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Envio sob demanda:</strong> apenas o resumo compacto necessário do seu contexto
            atual, o texto da pergunta, a imagem anexada ou o trecho de áudio gravado são enviados
            no momento da solicitação ao provedor de IA ativo (ex.: Groq, Google Gemini, Anthropic
            Claude ou OpenRouter).
          </li>
          <li>
            <strong>Não armazenamento permanente de mídia bruta:</strong> fotos de comprovantes e
            arquivos de áudio são processados em memória pelo servidor apenas para extrair os dados
            do lançamento ou transcrever sua fala (via Whisper) e <strong>não são gravados em banco
            de dados nem em disco permanente</strong> após a resposta.
          </li>
          <li>
            <strong>Não treinamento:</strong> utilizamos endpoints comerciais de API voltados a
            aplicações empresariais, sem autorizar o uso dos seus dados privados para treinamento de
            modelos públicos de terceiros.
          </li>
          <li>
            <strong>Chave própria (BYOK):</strong> se você configurar sua própria API Key em{' '}
            <strong>Configurações → IA &amp; Automações</strong>, ela é cifrada com{' '}
            <code>AES-256-GCM</code> em nosso banco e descriptografada apenas em memória no servidor
            no instante da chamada.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="oauth-seguranca" number="04" title="Tokens OAuth (Google / Microsoft 365) e segurança">
        <p>
          Todas as conexões opcionais (Google Calendar, Gmail, Google Tasks, Outlook Calendar,
          Outlook Mail e Microsoft To Do) utilizam <strong>OAuth 2.0 com PKCE (S256)</strong> e
          validação criptográfica de <code>state</code>.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Criptografia em repouso:</strong> <code>access_token</code>,{' '}
            <code>refresh_token</code> e chaves de API BYOK são protegidos com criptografia
            autenticada <strong>AES-256-GCM</strong> com envelope versionado e AAD vinculado ao seu{' '}
            <code>user_id</code> e à integração específica.
          </li>
          <li>
            <strong>Isolamento multi-tenant:</strong> todas as tabelas de dados do aplicativo são
            isoladas por <code>user_id</code> verificado em sessão server-side autenticada.
          </li>
          <li>
            <strong>Revogação a qualquer momento:</strong> você pode desconectar qualquer integração
            em <strong>Configurações → Integrações</strong>; o token é revogado junto ao provedor e
            removido imediatamente do banco de dados.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="suboperadores" number="05" title="Infraestrutura e suboperadores">
        <p>
          Para operar o LiFin OS com segurança e baixa latência, contamos com parceiros de
          infraestrutura certificados (com transferência internacional amparada por cláusulas
          contratuais padrão e medidas técnicas de criptografia):
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Neon (PostgreSQL Serverless):</strong> armazenamento relacional dos dados da
            sua conta com criptografia em trânsito (TLS) e em repouso.
          </li>
          <li>
            <strong>Vercel:</strong> hospedagem da aplicação web e execução das rotas de API.
          </li>
          <li>
            <strong>Stripe:</strong> processamento de pagamentos, gestão do teste de 14 dias e
            Portal do Cliente para faturas e cancelamentos.
          </li>
          <li>
            <strong>Provedores de IA (Groq, Google Gemini, Anthropic, OpenRouter):</strong>{' '}
            processamento sob demanda das interações do Assistente IA e transcrição de voz.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="cookies" number="06" title="Cookies e armazenamento local">
        <p>
          Utilizamos exclusivamente cookies técnicos estritamente necessários para autenticação e
          segurança:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Cookie de sessão (<code>httpOnly</code>, <code>SameSite=Lax</code>,{' '}
            <code>Secure</code> em produção):</strong> guarda apenas um token opaco cujo hash
            SHA-256 é validado no servidor.
          </li>
          <li>
            <strong>Cookie temporário de transação OAuth:</strong> duração curta (15 minutos) para
            proteger o retorno de login e integrações contra CSRF e interceptação de código.
          </li>
          <li>
            <strong>Preferências visuais no navegador:</strong> tema (claro/escuro), densidade e
            histórico local recente de conversas do chat (sem armazenar imagens brutas).
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="retencao-direitos" number="07" title="Seus direitos como titular (exportação e exclusão)">
        <p>
          Nos termos do art. 18 da LGPD, você tem direito a confirmação de tratamento, acesso,
          correção, portabilidade, revogação de consentimento e eliminação dos seus dados pessoais:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Portabilidade / Exportação imediata:</strong> você pode baixar um backup
            completo da sua conta em formato aberto <code>.json</code> a qualquer momento em{' '}
            <strong>Configurações → Dados &amp; Backup</strong>.
          </li>
          <li>
            <strong>Exclusão de conta e dados:</strong> você pode solicitar a exclusão definitiva da
            sua conta e de todos os registros associados (transações, metas, rotina, preferências e
            tokens OAuth) enviando e-mail para{' '}
            <a
              href="mailto:contato@lifinos.app"
              className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
            >
              contato@lifinos.app
            </a>{' '}
            a partir do endereço cadastrado. A exclusão é processada em até 15 dias corridos,
            ressalvados apenas registros fiscais mínimos exigidos por lei.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="encarregado" number="08" title="Contato e Encarregado de Dados (DPO)">
        <p>
          Para exercer qualquer direito previsto na LGPD, tirar dúvidas sobre segurança ou reportar
          incidentes, entre em contato com o nosso canal de privacidade pelo e-mail{' '}
          <a
            href="mailto:contato@lifinos.app"
            className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
          >
            contato@lifinos.app
          </a>
          . Consulte também nossos{' '}
          <Link
            href="/termos"
            className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
          >
            Termos de Uso
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
