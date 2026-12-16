import type { Metadata } from 'next';
import { RoutineDashboard } from '@/components/routine/RoutineDashboard';

export const metadata: Metadata = {
  title: 'Rotina | Life & Finance OS',
  description:
    'Rotina semanal, hábitos diários, grade horária de 30min, treinos, estudos e metas de performance.',
};

export default function RotinaPage() {
  return <RoutineDashboard />;
}
