import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Marcos & Prazos',
  description: 'Eventos, marcos e prazos com data real, fora da grade semanal recorrente.',
};

export default function RoutineMilestonesPage() {
  return <RoutineDashboard view="milestones" />;
}
