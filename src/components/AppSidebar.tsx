'use client';

import { ChevronDown, Lock, LogIn, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { Avatar } from '@/components/ui/Avatar';
import { useLifeOs } from '@/context/LifeOsContext';
import { describeSession } from '@/lib/authProviders';
import { cn } from '@/lib/cn';
import { t, type I18nKey } from '@/lib/i18n';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { MAIN_NAV, SETTINGS_NAV, isActivePath } from './navigation';

const MOBILE_I18N_KEYS: Record<string, I18nKey> = {
  '/home': 'nav.mobile.overview',
  '/finances': 'nav.mobile.finance',
  '/routine': 'nav.mobile.routine',
  '/performance': 'nav.mobile.performance',
  '/settings': 'nav.mobile.settings',
};

export function AppSidebar() {
  const pathname = usePathname();
  const {
    isSidebarCollapsed,
    toggleSidebarCollapsed,
    isMobileSidebarOpen,
    setMobileSidebarOpen,
    accountProfile,
    authSession,
    entitlements,
  } = useLifeOs();

  const lang = accountProfile.language;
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

  const sessionLabel = describeSession(authSession);
  const workspaceItems = MAIN_NAV.filter((item) => item.href !== '/settings');
  const settingsItem = MAIN_NAV.find((item) => item.href === '/settings');

  const renderLinks = (collapsed: boolean, showSettingsSublinks = false) => (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Navegação principal">
      <div className="space-y-1">
        {!collapsed && (
          <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {t(lang, 'nav.workspace')}
          </p>
        )}
        {workspaceItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          const locked = !!item.feature && !entitlements.can(item.feature);
          const label = t(lang, item.i18nKey);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={
                collapsed
                  ? `${label}${locked ? ' (locked)' : ''}`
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
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]',
                  locked && 'opacity-50',
                )}
                aria-hidden="true"
              />
              {!collapsed && (
                <span className={cn('truncate', locked && 'opacity-60')}>{label}</span>
              )}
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
        })}
      </div>

      <div className="space-y-1">
        {!collapsed && (
          <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {t(lang, 'nav.system')}
          </p>
        )}
        {(() => {
          const active = isActivePath(pathname, '/assistant');
          const label = t(lang, 'nav.assistant');
          const locked = !entitlements.can('aiAssistant');
          return (
            <Link
              href="/assistant"
              title={collapsed ? label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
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
              <Sparkles
                className={cn(
                  'h-[18px] w-[18px] shrink-0 text-violet-500 dark:text-violet-400',
                  locked && 'opacity-60',
                )}
                aria-hidden="true"
              />
              {!collapsed && (
                <span className={cn('truncate', locked && 'opacity-70')}>{label}</span>
              )}
              {!collapsed && locked && (
                <Lock
                  className="ml-auto h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  aria-label="Fora do plano"
                />
              )}
            </Link>
          );
        })()}

        {settingsItem &&
          (() => {
            const active = isActivePath(pathname, settingsItem.href);
            const Icon = settingsItem.icon;
            const label = t(lang, settingsItem.i18nKey);
            return (
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <Link
                    href={settingsItem.href}
                    title={collapsed ? label : undefined}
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
            );
          })()}
      </div>
    </nav>
  );

  const renderProfile = (collapsed: boolean) => (
    <div className="border-t border-[var(--border-subtle)] p-3">
      <div
        className={cn(
          'flex items-center gap-2.5 rounded-xl p-1.5',
          collapsed && 'justify-center p-1',
        )}
      >
        <Link
          href="/settings"
          title={collapsed ? `${accountProfile.displayName} · ${sessionLabel}` : undefined}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-[var(--bg-elevated)]',
            collapsed && 'flex-none justify-center',
          )}
        >
          <span className="relative shrink-0">
            <Avatar
              src={accountProfile.avatarDataUrl ?? accountProfile.avatarUrl}
              initials={accountProfile.avatarInitials}
              name={accountProfile.displayName}
              size="sm"
            />
            <span
              className={cn(
                'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg-surface)]',
                authSession.isAuthenticated ? 'bg-emerald-500' : 'bg-slate-400',
              )}
              aria-hidden="true"
            />
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-[var(--text-primary)]">
                {accountProfile.displayName}
              </span>
              <span className="block truncate text-[11px] text-[var(--text-muted)]">
                {sessionLabel}
              </span>
            </span>
          )}
        </Link>

        {!collapsed && (
          <Link
            href="/login"
            title={
              authSession.isAuthenticated ? t(lang, 'nav.switchAccount') : t(lang, 'nav.signIn')
            }
            aria-label={
              authSession.isAuthenticated ? t(lang, 'nav.switchAccount') : t(lang, 'nav.signIn')
            }
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );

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
            isSidebarCollapsed ? 'justify-center' : 'justify-between',
          )}
        >
          {!isSidebarCollapsed && (
            <Link href="/home" className="flex min-w-0 items-center">
              <BrandMark size="md" showWordmark subtitle="Life & Finance" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={
              isSidebarCollapsed ? t(lang, 'nav.expandSidebar') : t(lang, 'nav.collapseSidebar')
            }
            aria-expanded={!isSidebarCollapsed}
            title={
              isSidebarCollapsed ? t(lang, 'nav.expandSidebar') : t(lang, 'nav.collapseSidebar')
            }
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
        {renderLinks(isSidebarCollapsed)}
        {renderProfile(isSidebarCollapsed)}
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
            {renderLinks(false, true)}
            {renderProfile(false)}
          </aside>
        </div>
      )}

      {/* Mobile bottom navigation: 5 slots simétricos com Assistente IA em destaque no centro */}
      <nav
        aria-label="Navegação rápida mobile"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md md:hidden"
      >
        {(() => {
          const leftItems = workspaceItems.slice(0, 2); // Início, Finanças
          const rightItems = workspaceItems.slice(2, 4); // Rotina, Metas
          const aiActive = isActivePath(pathname, '/assistant');
          const aiLocked = !entitlements.can('aiAssistant');

          const renderBottomSlot = (item: (typeof workspaceItems)[number]) => {
            const active = isActivePath(pathname, item.href);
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
                  {t(lang, mobileKey)}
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
