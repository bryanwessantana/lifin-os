import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Plano & Recursos',
};

export default function PlanSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
