import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · IA & Automações',
};

export default function AiSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
