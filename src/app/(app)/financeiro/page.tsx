import type { Metadata } from 'next';
import { FinanceDashboard } from '@/components/finance/FinanceDashboard';

export const metadata: Metadata = {
  title: 'Financeiro | Life & Finance OS',
  description:
    'Controle mensal de entradas, saídas, contas fixas, meios de pagamento e metas financeiras.',
};

export default function FinanceiroPage() {
  return <FinanceDashboard />;
}
