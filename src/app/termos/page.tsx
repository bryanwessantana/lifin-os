import type { Metadata } from 'next';
import Link from 'next/link';
import {
  LegalPageShell,
  LegalSection,
  type LegalTocItem,
} from '@/components/marketing/LegalPageShell';

export const metadata: Metadata = {
  title: 'Termos de Uso',
  description:
    'Termos e condições de uso da plataforma LiFin OS, período de teste de 14 dias grátis, cancelamento e assinaturas Pessoal (CPF) e Business (CNPJ).',
};

const TOC: LegalTocItem[] = [
  { id: 'aceitacao', label: '1. Objeto e aceitação' },
  { id: 'conta', label: '2. Conta e acesso OAuth' },
  { id: 'teste-gratis', label: '3. 14 dias grátis e cobrança' },
  { id: 'planos', label: '4. Pessoal (CPF) e Business (CNPJ)' },
  { id: 'cancelamento', label: '5. Cancelamento e reembolso' },
  { id: 'assistente-ia', label: '6. Uso do Assistente IA' },
  { id: 'responsabilidade', label: '7. Limitação de responsabilidade' },
  { id: 'propriedade', label: '8. Propriedade intelectual' },
  { id: 'foro', label: '9. Alterações e foro' },
];

export default function TermosPage() {
  return (
    <LegalPageShell
      eyebrow="Termos de Uso"
      title="Termos e Condições de Uso"
      subtitle="Regras claras sobre o uso do LiFin OS, o período gratuito de 14 dias, cancelamento sem burocracia e os planos Pessoal (CPF) e Business (CNPJ)."
      updatedAt="Dezembro de 2026"
      icon="terms"
      toc={TOC}
      siblingHref="/privacidade"
      siblingLabel="Política de Privacidade"
    >
      <LegalSection id="aceitacao" number="01" title="Objeto e aceitação">
        <p>
          O <strong>LiFin OS</strong> é uma plataforma SaaS de organização financeira, metas
          patrimoniais, rotina semanal, acompanhamento de performance e assistência por inteligência
          artificial multimodal. Ao acessar o site, criar uma conta ou utilizar qualquer recurso do
          aplicativo, você concorda integralmente com estes Termos de Uso e com a nossa{' '}
          <Link
            href="/privacidade"
            className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
          >
            Política de Privacidade
          </Link>
          .
        </p>
        <p>
          Para utilizar o LiFin OS, você declara ter pelo menos 18 anos de idade (ou estar
          devidamente assistido por responsável legal) e possuir capacidade jurídica para contratar
          os serviços em nome próprio (CPF) ou de pessoa jurídica (CNPJ).
        </p>
      </LegalSection>

      <LegalSection id="conta" number="02" title="Conta, autenticação OAuth e segurança">
        <p>
          O acesso ao LiFin OS é realizado exclusivamente por autenticação federada segura (OAuth
          2.0) via <strong>Google</strong> ou <strong>Microsoft 365</strong>, sem criação ou
          armazenamento de senha própria em nossos servidores. No login inicial, solicitamos apenas
          os escopos mínimos de identidade (nome, e-mail e foto de perfil).
        </p>
        <p>
          Você é responsável por manter a segurança da sua conta Google ou Microsoft 365 e por toda
          atividade realizada enquanto autenticado no LiFin OS. Caso suspeite de acesso não
          autorizado, encerre a sessão em <strong>Configurações → Conta &amp; Perfil</strong> e
          revogue o acesso diretamente no painel de segurança do seu provedor.
        </p>
      </LegalSection>

      <LegalSection id="teste-gratis" number="03" title="Período de 14 dias grátis e cobrança no 15º dia">
        <p>
          Todas as novas assinaturas elegíveis contam com <strong>14 (quatorze) dias corridos de
          teste gratuito</strong> com acesso completo aos módulos do plano escolhido.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Sem cobrança antecipada:</strong> durante os 14 dias de avaliação, nenhum valor
            é debitado.
          </li>
          <li>
            <strong>Início da cobrança no 15º dia:</strong> caso você não cancele antes do término
            do 14º dia, a assinatura converte automaticamente para o ciclo escolhido (mensal ou
            anual com 20% de desconto) a partir do 15º dia, processada de forma segura via Stripe.
          </li>
          <li>
            <strong>Códigos de convite / Beta:</strong> contas ativadas com código promocional ou
            Beta seguem as condições específicas da campanha, sem cobrança automática enquanto o
            benefício estiver vigente.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="planos" number="04" title="Assinaturas Pessoal (CPF) e Business (CNPJ)">
        <p>
          O LiFin OS oferece planos individuais e empresariais, descritos com valores atualizados na
          página de{' '}
          <Link
            href="/planos"
            className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
          >
            Planos e Preços
          </Link>
          :
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Planos Pessoais (CPF):</strong> <em>Rotina &amp; Performance</em>,{' '}
            <em>Apenas Finanças</em>, <em>Completo</em> e <em>Personalizado</em> (seleção modular),
            com opção do add-on <em>IA &amp; Automações</em>. Uso estritamente individual e
            intransferível.
          </li>
          <li>
            <strong>Planos Business (CNPJ):</strong> <em>Starter</em> (até 3 assentos),{' '}
            <em>Team</em> (até 10 assentos), <em>Scale</em> (até 25 assentos) e{' '}
            <em>Enterprise / Sob medida</em>. Oferecem separação de workspace Pessoal (CPF) vs.
            Empresa (CNPJ), controle de papéis (Owner/Admin/Member) e relatórios por projeto ou
            centro de custo.
          </li>
        </ul>
        <p>
          Em contas Business, o administrador (Owner) é responsável pela gestão dos assentos
          convidados, pela conformidade trabalhista/fiscal dos dados inseridos e pelo pagamento da
          assinatura corporativa.
        </p>
      </LegalSection>

      <LegalSection id="cancelamento" number="05" title="Cancelamento, renovação e reembolso">
        <p>
          Não há fidelidade. Você pode alterar seu plano, trocar o ciclo de faturamento ou cancelar
          sua assinatura a qualquer momento diretamente em{' '}
          <strong>Configurações → Plano &amp; Recursos → Gerenciar assinatura</strong> (Portal do
          Cliente Stripe):
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Cancelamentos realizados <strong>antes do 15º dia do teste gratuito</strong> encerram o
            período de avaliação imediatamente sem gerar nenhuma cobrança.
          </li>
          <li>
            Após o início da cobrança recorrente, o cancelamento interrompe a renovação futura e
            mantém o acesso liberado até o final do período já pago.
          </li>
          <li>
            Em conformidade com o art. 49 do Código de Defesa do Consumidor (CDC), compras
            realizadas à distância podem ter solicitação de reembolso integral em até 7 dias após a
            primeira cobrança efetivada, mediante contato pelo e-mail{' '}
            <a
              href="mailto:contato@lifinos.app"
              className="font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
            >
              contato@lifinos.app
            </a>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="assistente-ia" number="06" title="Uso do Assistente IA e integrações opcionais">
        <p>
          O Assistente IA do LiFin OS permite analisar seus dados reais, interpretar fotos de
          comprovantes, transcrever comandos de voz e propor ações estruturadas (lançamentos,
          aportes em metas, tarefas e blocos de rotina).
        </p>
        <p>
          Toda alteração sugerida pela IA passa por uma <strong>prévia obrigatória</strong> com
          confirmação explícita do usuário e botão <strong>Desfazer</strong>. Apesar dos controles
          de validação, modelos de inteligência artificial podem cometer erros de leitura ou
          categorização; cabe a você revisar valores, datas e categorias antes de confirmar.
        </p>
        <p>
          Caso opte por usar sua própria chave de API (<strong>BYOK</strong> — Groq, Gemini, Claude
          ou OpenRouter), você é responsável pelos custos e limites contratados diretamente junto ao
          provedor escolhido.
        </p>
      </LegalSection>

      <LegalSection id="responsabilidade" number="07" title="Limitação de responsabilidade">
        <p>
          O LiFin OS é uma ferramenta de organização pessoal e empresarial. As métricas, projeções,
          alertas e respostas do Assistente IA têm caráter exclusivamente informativo e{' '}
          <strong>
            não constituem consultoria financeira, recomendação de investimentos, assessoria
            contábil, jurídica ou médica
          </strong>
          .
        </p>
        <p>
          Empregamos boas práticas de engenharia, backups gerenciados e criptografia para manter a
          disponibilidade da plataforma, mas não garantimos funcionamento ininterrupto em caso de
          falhas de terceiros (provedores de nuvem, OAuth, APIs bancárias ou de IA). Recomendamos
          exportar periodicamente o backup completo em <strong>Configurações → Dados &amp; Backup</strong>.
        </p>
      </LegalSection>

      <LegalSection id="propriedade" number="08" title="Propriedade intelectual e titularidade dos dados">
        <p>
          Todo o software, design, marcas, logotipos, textos e código-fonte do LiFin OS pertencem
          exclusivamente aos seus desenvolvedores e são protegidos pela legislação de propriedade
          intelectual.
        </p>
        <p>
          <strong>Seus dados pertencem a você.</strong> Você mantém titularidade integral sobre
          todos os lançamentos, metas, hábitos, rotinas e documentos inseridos na sua conta,
          concedendo ao LiFin OS apenas a licença técnica necessária para hospedar, processar,
          sincronizar e exibir essas informações a você.
        </p>
      </LegalSection>

      <LegalSection id="foro" number="09" title="Alterações dos termos e foro">
        <p>
          Podemos atualizar estes Termos de Uso periodicamente para refletir melhorias do produto ou
          exigências legais. Alterações relevantes serão comunicadas por aviso no aplicativo ou por
          e-mail com antecedência razoável.
        </p>
        <p>
          Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro
          do domicílio do consumidor (para usuários Pessoal/CPF) ou da comarca da sede da operadora
          do LiFin OS (para contratos Business/CNPJ) para dirimir eventuais controvérsias.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
