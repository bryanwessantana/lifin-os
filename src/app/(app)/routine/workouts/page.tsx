import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Treinos',
  description: 'Fichas de treino com séries, repetições, tempo e carga.',
};

export default function RoutineWorkoutsPage() {
  return <RoutineDashboard view="workouts" />;
}
