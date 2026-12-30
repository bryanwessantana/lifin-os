import type { Metadata } from 'next';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { PlansShowcase } from '@/components/plans/PlansShowcase';

export const metadata: Metadata = {
  title: 'Planos e Assinatura',
  description:
    'Compare os planos do LiFin OS ou monte seu plano personalizado com cálculo em tempo real.',
};

export default function PlanosPage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--bg-app)] font-sans text-[var(--text-primary)]">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <PlansShowcase />
      </main>
      <PublicFooter />
    </div>
  );
}
