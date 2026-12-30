'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Moon, Sun, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { EASE_EXPO } from '@/components/marketing/MotionPrimitives';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';

const ANCHOR_ITEMS = [
  { hash: '#produto', label: 'Produto' },
  { hash: '#recursos', label: 'Recursos' },
  { hash: '#precos', label: 'Preços' },
  { hash: '#faq', label: 'FAQ' },
] as const;

export function PublicNavbar() {
  const pathname = usePathname();
  const { setTheme } = useLifeOs();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHomeLanding = pathname === '/';
  const isSobre = pathname === '/sobre';

  const handleToggleTheme = () => {
    const isCurrentlyDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');
    setTheme(isCurrentlyDark ? 'light' : 'dark');
  };

  return (
    <div className="sticky top-0 z-40 px-3 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:px-6 sm:pt-[calc(0.75rem+env(safe-area-inset-top))] lg:px-8">
      <header className="mx-auto max-w-6xl rounded-2xl border border-[var(--border-subtle)]/90 bg-[var(--bg-surface)]/85 shadow-[var(--shadow-elevated)] backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-[60px] sm:gap-4 sm:px-5">
          {/* Esquerda: Logo */}
          <Link
            href="/"
            className="inline-flex min-w-0 shrink-0 items-center"
            onClick={() => setMobileMenuOpen(false)}
          >
            <BrandMark size="sm" showWordmark />
          </Link>

          {/* Centro: Navegação unificada */}
          <nav
            aria-label="Navegação pública"
            className="hidden items-center gap-1 md:flex"
          >
            {ANCHOR_ITEMS.map((item) => {
              const href = isHomeLanding ? item.hash : `/${item.hash}`;
              return isHomeLanding ? (
                <a
                  key={item.hash}
                  href={href}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.hash}
                  href={href}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)]"
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/sobre"
              aria-current={isSobre ? 'page' : undefined}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                isSobre
                  ? 'bg-cyan-500/12 font-semibold text-cyan-700 dark:text-cyan-300'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)]',
              )}
            >
              Sobre
            </Link>
          </nav>

          {/* Direita: Tema + Entrar + CTA + Menu Mobile */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Alternar tema claro e escuro"
              title="Alternar tema"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
              <Moon className="block h-4 w-4 dark:hidden" aria-hidden="true" />
            </button>

            <Link
              href="/login"
              className="hidden whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Entrar
            </Link>

            <Link
              href="/login"
              className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#111827] px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1f2937] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 sm:px-4 sm:text-sm"
            >
              <span className="min-[390px]:hidden">Começar</span>
              <span className="hidden min-[390px]:inline">Começar grátis</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Menu mobile dropdown em largura total */}
        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-nav"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_EXPO }}
              className="w-full overflow-hidden border-t border-[var(--border-subtle)] md:hidden"
            >
              <nav aria-label="Menu mobile" className="flex w-full flex-col gap-1 p-3">
                {ANCHOR_ITEMS.map((item) => {
                  const href = isHomeLanding ? item.hash : `/${item.hash}`;
                  return isHomeLanding ? (
                    <a
                      key={item.hash}
                      href={href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-[44px] w-full items-center rounded-xl px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.hash}
                      href={href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-[44px] w-full items-center rounded-xl px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  href="/sobre"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={isSobre ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] w-full items-center rounded-xl px-3.5 text-sm font-medium transition-colors',
                    isSobre
                      ? 'bg-cyan-500/12 font-semibold text-cyan-700 dark:text-cyan-300'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Sobre
                </Link>
                <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    Entrar na minha conta
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </div>
  );
}
