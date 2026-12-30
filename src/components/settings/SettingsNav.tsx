'use client';

import { Check, ChevronDown, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/ui/PageContainer';
import { SettingsSectionSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t, type I18nKey } from '@/lib/i18n';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { SETTINGS_NAV } from '../navigation';

const NAV_GROUPS: Array<{ titleKey: I18nKey; hrefs: string[] }> = [
  {
    titleKey: 'settings.group.general',
    hrefs: ['/settings', '/settings/appearance', '/settings/rules'],
  },
  {
    titleKey: 'settings.group.data',
    hrefs: ['/settings/data', '/settings/banks'],
  },
  {
    titleKey: 'settings.group.billing',
    hrefs: ['/settings/plan', '/settings/team', '/settings/ai', '/settings/integrations'],
  },
];

export function SettingsHydrationGate({ children }: { children: ReactNode }) {
  const { isHydrated } = useLifeOs();
  return (
    <>
      {!isHydrated && <SettingsSectionSkeleton />}
      <div className={isHydrated ? undefined : 'hidden'} aria-hidden={!isHydrated || undefined}>
        {children}
      </div>
    </>
  );
}

export function SettingsHeader() {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;

  return (
    <PageHeader
      icon={<Settings />}
      title={t(lang, 'settings.title')}
      description={t(lang, 'settings.subtitle')}
    />
  );
}

export function SettingsNav() {
  const pathname = usePathname();
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const byHref = new Map(SETTINGS_NAV.map((item) => [item.href, item]));

  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuPresence = useAnimatedPresence(menuOpen, 180);

  const activeItem =
    SETTINGS_NAV.find((item) => item.href === pathname) ?? SETTINGS_NAV[0];
  const ActiveIcon = activeItem.icon;

  // Atualiza dinamicamente o título da aba conforme a sub-rota ativa de Configurações
  useEffect(() => {
    document.title = `${t(lang, 'settings.title')} · ${t(lang, activeItem.i18nKey)}`;
  }, [activeItem.i18nKey, lang]);

  // Fecha o menu ao clicar fora ou pressionar Esc
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <nav aria-label={t(lang, 'settings.title')}>
      {/* Mobile / tablet (< lg): seletor compacto em largura total + menu agrupado */}
      <div ref={dropdownRef} className="relative lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-left shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
              <ActiveIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {t(lang, activeItem.i18nKey)}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
              menuOpen && 'rotate-180 text-[var(--text-primary)]',
            )}
            aria-hidden="true"
          />
        </button>

        {menuPresence.shouldRender && (
          <div
            role="menu"
            className={cn(
              'absolute inset-x-0 top-[calc(100%+0.5rem)] z-30 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-elevated)]',
              'origin-top transition-[opacity,transform] duration-[180ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
              menuPresence.isVisible
                ? 'translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0',
            )}
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.titleKey} className="space-y-1">
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t(lang, group.titleKey)}
                </p>
                {group.hrefs.map((href) => {
                  const tab = byHref.get(href);
                  if (!tab) return null;
                  const active = pathname === tab.href;
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      role="menuitem"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMenuOpen(false)}
                      className={cn(
                        'flex min-h-[40px] items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t(lang, tab.i18nKey)}</span>
                      </span>
                      {active && (
                        <Check
                          className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop: grouped vertical sidebar */}
      <div className="hidden space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-card)] lg:block">
        {NAV_GROUPS.map((group) => (
          <div key={group.titleKey} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t(lang, group.titleKey)}
            </p>
            {group.hrefs.map((href) => {
              const tab = byHref.get(href);
              if (!tab) return null;
              const active = pathname === tab.href;
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(lang, tab.i18nKey)}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
