import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Treinos & Estudos',
  description: 'Fichas de treino, planos de estudo e metas de performance semanal.',
};

export default function RoutinePlansPage() {
  return <RoutineDashboard view="plans" />;
}
