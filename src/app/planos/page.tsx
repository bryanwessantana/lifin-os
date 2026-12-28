import type { Metadata } from 'next';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PlansShowcase } from '@/components/plans/PlansShowcase';

export const metadata: Metadata = {
  title: 'Planos e Assinatura',
  description:
    'Compare os planos do LiFin OS ou monte seu plano personalizado com cálculo em tempo real.',
};

export default function PlanosPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--bg-app)]">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <PlansShowcase />
      </main>
    </div>
  );
}
