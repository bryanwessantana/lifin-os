import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Contas Bancárias',
};

export default function BanksSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
