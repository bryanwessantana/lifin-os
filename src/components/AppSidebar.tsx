'use client';

import { Gem, Lock, LogIn, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { Avatar } from '@/components/ui/Avatar';
import { useLifeOs } from '@/context/LifeOsContext';
import { describeSession } from '@/lib/authProviders';
import { cn } from '@/lib/cn';
import { describeSubscription } from '@/lib/plans';
import { MAIN_NAV, isActivePath } from './navigation';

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
    planSubscription,
    setAssistantOpen,
  } = useLifeOs();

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

  const renderLinks = (collapsed: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3" aria-label="Navegação principal">
      {!collapsed && (
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Menu</p>
      )}
      {MAIN_NAV.map((item) => {
        const active = isActivePath(pathname, item.href);
        const Icon = item.icon;
        const locked = !!item.feature && !entitlements.can(item.feature);
        return (
          <Link
            key={item.href}
            href={item.href}
            title={collapsed ? `${item.label}${locked ? ' (fora do plano)' : ''}` : locked ? 'Fora do seu plano' : undefined}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
              active
                ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]',
              collapsed && 'justify-center px-0',
            )}
          >
            {active && (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-cyan-500" aria-hidden="true" />
            )}
            <Icon className={cn('h-[18px] w-[18px] shrink-0', locked && 'opacity-50')} aria-hidden="true" />
            {!collapsed && <span className={cn('truncate', locked && 'opacity-60')}>{item.label}</span>}
            {locked &&
              (collapsed ? (
                <Lock className="absolute right-1.5 top-1.5 h-2.5 w-2.5 text-violet-500" aria-label="Fora do plano" />
              ) : (
                <Lock className="ml-auto h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="Fora do plano" />
              ))}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        title={collapsed ? 'Assistente IA' : undefined}
        className={cn(
          'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-violet-500/10 hover:text-violet-700 dark:hover:text-violet-300',
          collapsed && 'justify-center px-0',
        )}
      >
        <Sparkles className="h-[18px] w-[18px] shrink-0 text-violet-500" aria-hidden="true" />
        {!collapsed && <span className="truncate">Assistente IA</span>}
        {!collapsed && !entitlements.can('aiAssistant') && (
          <Lock className="ml-auto h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="Fora do plano" />
        )}
      </button>
    </nav>
  );

  const renderProfile = (collapsed: boolean) => (
    <div className="space-y-2 border-t border-[var(--border-subtle)] p-2.5">
      <Link
        href="/configuracoes"
        title={collapsed ? `${accountProfile.displayName} · ${sessionLabel}` : undefined}
        className={cn(
          'flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[var(--bg-subtle)]/60',
          collapsed && 'justify-center p-1.5',
        )}
      >
        <span className="relative">
          <Avatar
            src={accountProfile.avatarDataUrl ?? accountProfile.avatarUrl}
            initials={accountProfile.avatarInitials}
            name={accountProfile.displayName}
            size={collapsed ? 'sm' : 'md'}
          />
          <span
            className={cn(
              'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[var(--bg-elevated)]',
              authSession.isAuthenticated ? 'bg-emerald-500' : 'bg-slate-400',
            )}
            aria-hidden="true"
          />
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{accountProfile.displayName}</span>
            <span className="block truncate text-[11px] text-[var(--text-muted)]">{sessionLabel}</span>
          </span>
        )}
      </Link>

      {!collapsed && (
        <Link
          href="/configuracoes/plano"
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]"
          title="Plano de teste (local, sem cobrança)"
        >
          <Gem className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-hidden="true" />
          <span className="truncate">{describeSubscription(planSubscription)}</span>
        </Link>
      )}

      {!collapsed && (
        <Link
          href="/login"
          className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          {authSession.isAuthenticated ? 'Trocar conta / sessão' : 'Entrar'}
        </Link>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop / tablet */}
      <aside
        className={cn(
          'hidden border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition-[width] duration-200 md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col',
          isSidebarCollapsed ? 'md:w-[68px]' : 'md:w-60 2xl:w-64',
        )}
      >
        <div className={cn('flex h-14 items-center border-b border-[var(--border-subtle)] px-3', isSidebarCollapsed ? 'justify-center' : 'justify-between')}>
          {!isSidebarCollapsed && (
            <Link href="/" className="flex min-w-0 items-center">
              <BrandMark size="md" showWordmark subtitle="Life & Finance" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={isSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            aria-expanded={!isSidebarCollapsed}
            title={isSidebarCollapsed ? 'Expandir' : 'Recolher'}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]"
          >
            {isSidebarCollapsed ? <PanelLeftOpen className="h-4.5 w-4.5" /> : <PanelLeftClose className="h-4.5 w-4.5" />}
          </button>
        </div>
        {renderLinks(isSidebarCollapsed)}
        {renderProfile(isSidebarCollapsed)}
      </aside>

      {/* Mobile drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Menu lateral">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] animate-fade-in" onClick={() => setMobileSidebarOpen(false)} aria-hidden="true" />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl animate-fade-in">
            <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <Link href="/" className="flex items-center">
                <BrandMark size="md" showWordmark subtitle="Life & Finance" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Fechar menu"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            {renderLinks(false)}
            {renderProfile(false)}
          </aside>
        </div>
      )}
    </>
  );
}
