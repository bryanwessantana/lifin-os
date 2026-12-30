'use client';

import { Monitor, Moon, Plus, Search, Sun } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { ProfileWorkspaceMenu } from '@/components/WorkspaceSwitcher';
import { useLifeOs } from '@/context/LifeOsContext';
import { getRouteTitleLocalized, t } from '@/lib/i18n';
import { getWorkspaceCopy } from '@/lib/workspaceLabels';

export function AppHeader() {
  const pathname = usePathname();
  const {
    theme,
    toggleTheme,
    setCommandPaletteOpen,
    setQuickAddOpen,
    accountProfile,
    activeWorkspace,
    storageError,
    clearStorageError,
  } = useLifeOs();

  const lang = accountProfile.language;
  const meta = getRouteTitleLocalized(pathname, lang);
  const wsCopy = getWorkspaceCopy(activeWorkspace.type, lang);
  const displayTitle = wsCopy.navByHref[pathname] ?? meta.title;
  const overviewSubtitle = t(lang, 'nav.overview');
  const firstName = accountProfile.displayName.trim().split(/\s+/)[0] || (lang === 'en' ? 'User' : 'Usuário');
  const isOverview = pathname === '/home';
  const isSettings = pathname === '/settings' || pathname.startsWith('/settings/');

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const themeLabel =
    theme === 'light'
      ? t(lang, 'topbar.themeLight')
      : theme === 'dark'
        ? t(lang, 'topbar.themeDark')
        : t(lang, 'topbar.themeSystem');

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Link href="/home" aria-label="LiFin OS" className="shrink-0 md:hidden">
            <BrandMark size="xs" />
          </Link>

          <div className="min-w-0">
            {isOverview ? (
              <div className="flex flex-col">
                <span className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  {t(lang, 'topbar.hello')}, {firstName}
                </span>
                <span className="hidden text-[11px] text-[var(--text-muted)] sm:block">
                  {overviewSubtitle}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-sm">
                {meta.section && (
                  <>
                    <span className="hidden text-[var(--text-muted)] sm:inline">{meta.section}</span>
                    <span className="hidden text-[var(--border-strong)] sm:inline">/</span>
                  </>
                )}
                <span className="truncate font-semibold tracking-tight text-[var(--text-primary)]">
                  {displayTitle}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title={`${t(lang, 'topbar.search')} (Ctrl/Cmd + K)`}
            aria-label={t(lang, 'topbar.search')}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:w-52 sm:justify-between sm:px-3"
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t(lang, 'topbar.search')}</span>
            </span>
            <span className="hidden sm:inline-flex">
              <Kbd>⌘K</Kbd>
            </span>
          </button>

          <Button
            variant="primary"
            size="sm"
            className="h-9 w-9 px-0 sm:w-auto sm:px-3"
            onClick={() => setQuickAddOpen(true)}
            aria-label={t(lang, 'topbar.quick')}
            icon={<Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />}
          >
            <span className="hidden sm:inline">{t(lang, 'topbar.quick')}</span>
          </Button>

          {/* Alternância de tema apenas no desktop (>= md); no mobile fica em Configurações → Aparência e ⌘K */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            className="hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] md:flex"
          >
            <ThemeIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          <ProfileWorkspaceMenu isSettingsActive={isSettings} />
        </div>
        </div>
      </header>

      {storageError && (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-center justify-between gap-3 border-b border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs text-rose-800 dark:text-rose-200 sm:px-6 lg:px-8"
        >
          <span>{storageError}</span>
          <button
            type="button"
            onClick={clearStorageError}
            className="rounded-lg px-2 py-1 font-medium hover:bg-rose-500/15"
          >
            Dispensar
          </button>
        </div>
      )}
    </>
  );
}
