import type { Metadata } from 'next';
import { ConfigurableDashboard } from '@/components/dashboard/ConfigurableDashboard';

export const metadata: Metadata = {
  title: 'Visão Geral',
  description:
    'Dashboard mensal configurável com KPIs, saúde do orçamento, meios de pagamento, categorias e evolução anual.',
};

export default function HomePage() {
  return <ConfigurableDashboard />;
}
