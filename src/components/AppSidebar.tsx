'use client';

import { ChevronDown, Lock, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t, type I18nKey } from '@/lib/i18n';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { getWorkspaceCopy } from '@/lib/workspaceLabels';
import { MAIN_NAV, SETTINGS_NAV, isActivePath, type NavItem } from './navigation';

const MOBILE_I18N_KEYS: Record<string, I18nKey> = {
  '/home': 'nav.mobile.overview',
  '/finances': 'nav.mobile.finance',
  '/routine': 'nav.mobile.routine',
  '/performance': 'nav.mobile.performance',
  '/settings': 'nav.mobile.settings',
};

const MOBILE_BOTTOM_LEFT_HREFS = ['/home', '/finances'] as const;
const MOBILE_BOTTOM_RIGHT_HREFS = ['/routine', '/performance'] as const;

export function AppSidebar() {
  const pathname = usePathname();
  const {
    isSidebarCollapsed,
    toggleSidebarCollapsed,
    isMobileSidebarOpen,
    setMobileSidebarOpen,
    accountProfile,
    activeWorkspace,
    entitlements,
  } = useLifeOs();

  const lang = accountProfile.language;
  const wsCopy = getWorkspaceCopy(activeWorkspace.type, lang);
  const mobileDrawer = useAnimatedPresence(isMobileSidebarOpen, 220);
  const isInSettings = isActivePath(pathname, '/settings');
  const [settingsExpandedOverride, setSettingsExpandedOverride] = useState<boolean | null>(null);
  const isSettingsExpanded = settingsExpandedOverride ?? isInSettings;

  // Fecha o drawer mobile ao trocar de rota e com Esc
  useEffect(() => {
    setMobileSidebarOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileSidebarOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileSidebarOpen, setMobileSidebarOpen]);

  const financeGroup = MAIN_NAV.filter((item) => item.group === 'finance');
  const routineGroup = MAIN_NAV.filter((item) => item.group === 'routine');
  const assistantGroup = MAIN_NAV.filter((item) => item.group === 'assistant');
  const settingsItem = MAIN_NAV.find((item) => item.href === '/settings');
  const navByHref = new Map(MAIN_NAV.map((item) => [item.href, item]));

  const renderNavItem = (item: NavItem, collapsed: boolean) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    const locked = !!item.feature && !entitlements.can(item.feature);
    const label = wsCopy.navByHref[item.href] ?? t(lang, item.i18nKey);
    const isAssistant = item.href === '/assistant';

    return (
      <Link
        key={item.href}
        href={item.href}
        title={
          collapsed
            ? `${label}${locked ? ' (bloqueado)' : ''}`
            : locked
              ? 'Fora do seu plano'
              : undefined
        }
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
          active
            ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
          collapsed && 'justify-center px-0',
        )}
      >
        {active && !collapsed && (
          <span
            className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-[var(--text-primary)] dark:bg-cyan-400"
            aria-hidden="true"
          />
        )}
        <Icon
          className={cn(
            'h-[18px] w-[18px] shrink-0',
            isAssistant
              ? 'text-violet-500 dark:text-violet-400'
              : active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]',
            locked && 'opacity-50',
          )}
          aria-hidden="true"
        />
        {!collapsed && <span className={cn('truncate', locked && 'opacity-60')}>{label}</span>}
        {locked &&
          (collapsed ? (
            <Lock
              className="absolute right-1.5 top-1.5 h-2.5 w-2.5 text-[var(--text-muted)]"
              aria-label="Fora do plano"
            />
          ) : (
            <Lock
              className="ml-auto h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
              aria-label="Fora do plano"
            />
          ))}
      </Link>
    );
  };

  const renderLinks = (collapsed: boolean) => (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-5" aria-label="Navegação principal">
      {/* Bloco 1: Visão Geral, Financeiro, Reservas & Metas */}
      <div className="space-y-1">{financeGroup.map((item) => renderNavItem(item, collapsed))}</div>

      <div className="mx-2 border-t border-[var(--border-subtle)]/70" aria-hidden="true" />

      {/* Bloco 2: Rotina, Grade Horária, Marcos & Prazos, Performance */}
      <div className="space-y-1">{routineGroup.map((item) => renderNavItem(item, collapsed))}</div>

      <div className="mx-2 border-t border-[var(--border-subtle)]/70" aria-hidden="true" />

      {/* Bloco 3: Assistente IA */}
      <div className="space-y-1">
        {assistantGroup.map((item) => renderNavItem(item, collapsed))}
      </div>
    </nav>
  );

  const renderFooterSettings = (
    collapsed: boolean,
    options?: { showSettingsSublinks?: boolean; showCollapseToggle?: boolean },
  ) => {
    const showSettingsSublinks = options?.showSettingsSublinks ?? false;
    const showCollapseToggle = options?.showCollapseToggle ?? false;
    if (!settingsItem) return null;
    const active = isActivePath(pathname, settingsItem.href);
    const Icon = settingsItem.icon;
    const label = t(lang, settingsItem.i18nKey);

    return (
      <div className="border-t border-[var(--border-subtle)] p-3">
        <div className="space-y-1">
          {showCollapseToggle && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={
                collapsed ? t(lang, 'nav.expandSidebar') : t(lang, 'nav.collapseSidebar')
              }
              aria-expanded={!collapsed}
              title={
                collapsed ? t(lang, 'nav.expandSidebar') : t(lang, 'nav.collapseSidebar')
              }
              className={cn(
                'flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                collapsed && 'justify-center px-0',
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate text-xs">
                    {lang === 'en' ? 'Collapse menu' : 'Recolher menu'}
                  </span>
                </>
              )}
            </button>
          )}

          <div className="flex items-center gap-1">
            <Link
              href={settingsItem.href}
              title={collapsed ? label : undefined}
              aria-label={collapsed ? label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex h-10 flex-1 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                active
                  ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                collapsed && 'justify-center px-0',
              )}
            >
              {active && !collapsed && (
                <span
                  className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-[var(--text-primary)] dark:bg-cyan-400"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={cn(
                  'h-[18px] w-[18px] shrink-0',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]',
                )}
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">{label}</span>}
            </Link>

            {!collapsed && showSettingsSublinks && (
              <button
                type="button"
                onClick={() => setSettingsExpandedOverride(!isSettingsExpanded)}
                aria-expanded={isSettingsExpanded}
                aria-label={
                  isSettingsExpanded
                    ? 'Recolher submenus de Configurações'
                    : 'Expandir submenus de Configurações'
                }
                className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <ChevronDown
                  className={cn(
                    'h-4 w-4 transition-transform duration-200',
                    isSettingsExpanded && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {!collapsed && showSettingsSublinks && isSettingsExpanded && (
            <div className="ml-4 space-y-0.5 border-l border-[var(--border-subtle)] pl-2.5">
              {SETTINGS_NAV.map((sub) => {
                const subActive = pathname === sub.href;
                const SubIcon = sub.icon;
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    aria-current={subActive ? 'page' : undefined}
                    className={cn(
                      'flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                      subActive
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <SubIcon
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        subActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t(lang, sub.i18nKey)}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop / tablet */}
      <aside
        className={cn(
          'hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col',
          isSidebarCollapsed ? 'md:w-[72px]' : 'md:w-60 2xl:w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-[var(--border-subtle)] px-3.5',
            isSidebarCollapsed ? 'justify-center' : 'justify-start',
          )}
        >
          <Link
            href="/home"
            aria-label="LiFin OS"
            title="LiFin OS"
            className="flex min-w-0 items-center transition-opacity hover:opacity-90"
          >
            {isSidebarCollapsed ? (
              <BrandMark size="sm" />
            ) : (
              <BrandMark size="md" showWordmark subtitle="Life & Finance" />
            )}
          </Link>
        </div>
        {renderLinks(isSidebarCollapsed)}
        {renderFooterSettings(isSidebarCollapsed, { showCollapseToggle: true })}
      </aside>

      {/* Mobile drawer com animação suave de abertura e fechamento */}
      {mobileDrawer.shouldRender && (
        <div
          className={cn(
            'fixed inset-0 z-50 flex md:hidden',
            !mobileDrawer.isVisible && 'pointer-events-none',
          )}
          role="dialog"
          aria-modal="true"
          aria-label="Menu lateral"
        >
          <div
            className={cn(
              'fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
              mobileDrawer.isVisible ? 'opacity-100' : 'opacity-0',
            )}
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside
            className={cn(
              'relative z-10 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl',
              'transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
              mobileDrawer.isVisible ? 'translate-x-0' : '-translate-x-full',
            )}
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <Link href="/home" className="flex items-center">
                <BrandMark size="md" showWordmark subtitle="Life & Finance" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Fechar menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderLinks(false)}
            {renderFooterSettings(false, { showSettingsSublinks: true })}
          </aside>
        </div>
      )}

      {/* Mobile bottom navigation: 5 slots simétricos com Assistente IA em destaque no centro */}
      <nav
        aria-label="Navegação rápida mobile"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md md:hidden"
      >
        {(() => {
          const leftItems = MOBILE_BOTTOM_LEFT_HREFS.map((h) => navByHref.get(h)).filter(
            (i): i is NavItem => Boolean(i),
          );
          const rightItems = MOBILE_BOTTOM_RIGHT_HREFS.map((h) => navByHref.get(h)).filter(
            (i): i is NavItem => Boolean(i),
          );
          const aiActive = isActivePath(pathname, '/assistant');
          const aiLocked = !entitlements.can('aiAssistant');

          const renderBottomSlot = (item: NavItem) => {
            // Na barra inferior, "Rotina" representa também Grade Horária e Marcos & Prazos
            const active =
              isActivePath(pathname, item.href) ||
              (item.href === '/routine' && pathname.startsWith('/routine/'));
            const Icon = item.icon;
            const locked = !!item.feature && !entitlements.can(item.feature);
            const mobileKey = MOBILE_I18N_KEYS[item.href] ?? item.i18nKey;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1 text-[10px] font-medium transition-colors',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  locked && 'opacity-50',
                )}
              >
                <Icon
                  className={cn(
                    'h-[19px] w-[19px] transition-transform',
                    active && 'scale-105 text-[var(--brand-primary)]',
                  )}
                  aria-hidden="true"
                />
                <span className={cn('truncate', active && 'font-semibold')}>
                  {wsCopy.mobileByHref[item.href] ?? t(lang, mobileKey)}
                </span>
              </Link>
            );
          };

          return (
            <>
              {leftItems.map(renderBottomSlot)}

              {/* Centro em destaque: Assistente IA */}
              <Link
                href="/assistant"
                aria-label={t(lang, 'nav.assistant')}
                aria-current={aiActive ? 'page' : undefined}
                className={cn(
                  'group flex min-h-[46px] min-w-0 flex-col items-center justify-end gap-1 pb-1 text-[10px] font-semibold transition-colors',
                  aiActive ? 'text-[var(--brand-primary)]' : 'text-[var(--text-secondary)]',
                  aiLocked && 'opacity-65',
                )}
              >
                <span
                  className={cn(
                    '-mt-5 flex h-12 w-12 items-center justify-center rounded-full shadow-lg ring-4 ring-[var(--bg-surface)] transition-transform duration-150 group-active:scale-95',
                    aiActive
                      ? 'bg-gradient-to-tr from-violet-600 to-cyan-500 text-white shadow-cyan-500/25 dark:from-violet-500 dark:to-cyan-400 dark:text-slate-950'
                      : 'bg-[#111827] text-white hover:bg-[#1f2937] dark:bg-gradient-to-tr dark:from-violet-500 dark:to-cyan-400 dark:text-slate-950',
                  )}
                >
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="truncate">{t(lang, 'nav.mobile.assistant')}</span>
              </Link>

              {rightItems.map(renderBottomSlot)}
            </>
          );
        })()}
      </nav>
    </>
  );
}
