import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Equipe & Assentos',
};

export default function TeamSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
