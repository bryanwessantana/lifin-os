import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Regras & Metas',
};

export default function RulesSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
