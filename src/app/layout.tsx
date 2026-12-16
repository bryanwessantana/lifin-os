import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { LifeOsProvider } from '@/context/LifeOsContext';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'LiFin OS',
    template: '%s | LiFin OS',
  },
  description:
    'LiFin OS — Sistema pessoal de gestão financeira, metas e rotina semanal.',
  applicationName: 'LiFin OS',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0f14' },
  ],
};

/**
 * Aplica o tema salvo ANTES da pintura e da hidratação, evitando o "flash"
 * do tema escuro para quem escolheu o claro. Só toca em atributos do <html>,
 * que tem `suppressHydrationWarning` (diferença esperada e limitada a ele).
 */
const THEME_BOOTSTRAP = `(function(){try{var t=localStorage.getItem('lifin-os:ui:theme:v1');var d=t==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches):t!=='light';var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(_){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="dark h-full antialiased" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      {/* Extensões (ex.: ColorZilla `cz-shortcut-listen`, Grammarly) injetam atributos no <body>;
          suppressHydrationWarning cobre só os atributos do próprio body, não os filhos. */}
      <body
        className="min-h-full bg-[var(--bg-app)] font-sans text-[var(--text-primary)] selection:bg-cyan-500/30"
        suppressHydrationWarning
      >
        <LifeOsProvider>{children}</LifeOsProvider>
      </body>
    </html>
  );
}
