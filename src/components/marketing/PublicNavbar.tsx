'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';

const PUBLIC_LINKS = [
  { href: '/apresentacao', label: 'Apresentação' },
  { href: '/planos', label: 'Planos' },
  { href: '/login', label: 'Entrar' },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useLifeOs();

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/apresentacao" className="flex items-center">
          <BrandMark size="md" showWordmark subtitle="Life & Finance" />
        </Link>

        <nav aria-label="Navegação pública" className="flex items-center gap-1.5 sm:gap-3">
          {PUBLIC_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
                  active
                    ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]',
                )}
              >
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema (Claro, Escuro ou Sistema)"
            className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
          >
            {theme === 'light' ? '☀ Claro' : theme === 'dark' ? '☾ Escuro' : '◐ Sistema'}
          </button>

          <Link
            href="/"
            className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 sm:px-4"
          >
            Abrir App
          </Link>
        </nav>
      </div>
    </header>
  );
}
