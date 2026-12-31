import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { LifeOsProvider } from '@/context/LifeOsContext';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'LiFin OS',
    template: '%s',
  },
  description:
    'LiFin OS — Finanças, metas e rotina em sincronia com assistente IA multimodal.',
  applicationName: 'LiFin OS',
  appleWebApp: {
    capable: true,
    title: 'LiFin OS',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
};

/**
 * Aplica o tema salvo ANTES da pintura e da hidratação, evitando o "flash"
 * do tema escuro para quem escolheu o claro. Só toca em atributos do <html>,
 * que tem `suppressHydrationWarning` (diferença esperada e limitada a ele).
 */
const THEME_BOOTSTRAP = `(function(){try{var t=localStorage.getItem('lifin-os:ui:theme:v1');var d=t==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches):t!=='light';var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';var dn=localStorage.getItem('lifin-os:ui:density:v1');if(dn==='compact'||dn==='comfortable'){e.dataset.density=dn;}}catch(_){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`dark h-full antialiased ${plusJakarta.variable} ${jetbrainsMono.variable}`}
      style={{ colorScheme: 'dark' }}
      suppressHydrationWarning
    >
      <head suppressHydrationWarning>
        <script
          id="lifin-theme-bootstrap"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }}
        />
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
