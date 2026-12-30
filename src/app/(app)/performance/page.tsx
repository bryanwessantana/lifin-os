import type { Metadata } from 'next';
import { PerformanceDashboard } from '@/components/performance/PerformanceDashboard';

export const metadata: Metadata = {
  title: 'Performance',
  description:
    'Quadro consolidado de aderência de rotina e atingimento de metas financeiras.',
};

export default function PerformancePage() {
  return <PerformanceDashboard />;
}
