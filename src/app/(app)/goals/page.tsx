import type { Metadata } from 'next';
import { GoalsDashboard } from '@/components/finance/GoalsDashboard';

export const metadata: Metadata = {
  title: 'Reservas & Metas',
  description:
    'Acompanhe reservas, investimentos, aportes mensais e o progresso acumulado de cada meta financeira.',
};

export default function GoalsPage() {
  return <GoalsDashboard />;
}
