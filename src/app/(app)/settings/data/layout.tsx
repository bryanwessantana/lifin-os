import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Dados & Backup',
};

export default function DataSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
