import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Integrações',
};

export default function IntegrationsSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
