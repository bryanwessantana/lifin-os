'use client';

import { Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';

const PUBLIC_LINKS = [
  { href: '/', label: 'Início', hideBelowSm: true },
  { href: '/planos', label: 'Planos', hideBelowSm: false },
  { href: '/login', label: 'Entrar', hideBelowSm: false },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const { setTheme } = useLifeOs();

  const handleToggleTheme = () => {
    const isCurrentlyDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');
    setTheme(isCurrentlyDark ? 'light' : 'dark');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3.5 sm:gap-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 shrink-0 items-center">
          <BrandMark size="sm" showWordmark />
        </Link>

        <nav aria-label="Navegação pública" className="flex shrink-0 items-center gap-1 sm:gap-2.5">
          {PUBLIC_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:text-sm',
                  item.hideBelowSm && 'hidden sm:inline-flex',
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
            onClick={handleToggleTheme}
            aria-label="Alternar tema claro e escuro"
            title="Alternar tema"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
            <Moon className="block h-4 w-4 dark:hidden" aria-hidden="true" />
          </button>

          <Link
            href="/login"
            className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#111827] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1f2937] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 sm:px-4 sm:text-sm"
          >
            <span className="min-[390px]:hidden">Começar</span>
            <span className="hidden min-[390px]:inline">Começar grátis</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
