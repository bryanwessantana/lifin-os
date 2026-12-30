import type { Metadata } from 'next';
import {
  SettingsHeader,
  SettingsHydrationGate,
  SettingsNav,
} from '@/components/settings/SettingsNav';
import { PageContainer } from '@/components/ui/PageContainer';

export const metadata: Metadata = {
  title: 'Configurações · Conta & Perfil',
};

export default function ConfiguracoesLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageContainer>
      <SettingsHeader />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="lg:sticky lg:top-24">
          <SettingsNav />
        </aside>

        <div className="min-w-0 space-y-[var(--space-stack)]">
          <SettingsHydrationGate>{children}</SettingsHydrationGate>
        </div>
      </div>
    </PageContainer>
  );
}
