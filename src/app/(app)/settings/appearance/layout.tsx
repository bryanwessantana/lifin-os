import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Configurações · Aparência',
};

export default function AppearanceSettingsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
