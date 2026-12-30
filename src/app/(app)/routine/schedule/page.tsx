import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Grade Horária',
  description: 'Grade horária semanal (05:00 – 22:30), categorias e templates de semana.',
};

export default function RoutineSchedulePage() {
  return <RoutineDashboard view="schedule" />;
}
