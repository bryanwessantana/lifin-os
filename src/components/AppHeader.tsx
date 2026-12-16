'use client';

import { usePathname } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { useLifeOs } from '@/context/LifeOsContext';

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Visão Geral',
  '/financeiro': 'Financeiro',
  '/rotina': 'Rotina Semanal',
  '/performance': 'Performance Consolidada',
  '/configuracoes': 'Configurações · Conta & Perfil',
  '/configuracoes/aparencia': 'Configurações · Aparência & Dashboard',
  '/configuracoes/regras': 'Configurações · Regras',
  '/configuracoes/integracoes': 'Configurações · Integrações (v2.0)',
  '/login': 'Acesso & Sessão',
};

export function AppHeader() {
  const pathname = usePathname();
  const {
    theme,
    toggleTheme,
    setCommandPaletteOpen,
    setQuickAddOpen,
    setMobileSidebarOpen,
    storageError,
    clearStorageError,
  } = useLifeOs();

  const currentTitle = ROUTE_TITLES[pathname] ?? 'LiFin OS';

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Abrir menu lateral"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] md:hidden"
          >
            ☰
          </button>

          <BrandMark size="xs" className="md:hidden" />

          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            {currentTitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema (Claro, Escuro ou Sistema)"
            title="Alternar tema (Claro / Escuro / Sistema)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            {theme === 'light'
              ? '☀ Claro'
              : theme === 'dark'
                ? '☾ Escuro'
                : '◐ Sistema'}
          </button>

          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="rounded-lg bg-cyan-600 dark:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors hover:bg-cyan-500 dark:hover:bg-cyan-400"
          >
            + Rápido
          </button>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Buscar ou executar comando (Ctrl/Cmd + K)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-secondary)] transition-colors hover:border-cyan-500/40 hover:text-cyan-600 dark:hover:text-cyan-300"
          >
            ⌘K
          </button>
        </div>
      </header>

      {storageError && (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-center justify-between gap-3 border-b border-rose-500/30 bg-rose-500/15 px-4 py-2 text-xs text-rose-800 dark:text-rose-200 sm:px-6 lg:px-8"
        >
          <span>{storageError}</span>
          <button
            type="button"
            onClick={clearStorageError}
            className="rounded px-2 py-0.5 font-semibold hover:bg-rose-500/20"
          >
            Dispensar
          </button>
        </div>
      )}
    </>
  );
}
