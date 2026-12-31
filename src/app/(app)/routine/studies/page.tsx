import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Estudos',
  description: 'Planos de estudo organizados em módulos.',
};

export default function RoutineStudiesPage() {
  return <RoutineDashboard view="studies" />;
}
