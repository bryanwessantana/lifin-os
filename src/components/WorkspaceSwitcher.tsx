'use client';

import {
  Building2,
  Check,
  ChevronDown,
  Loader2,
  Plus,
  Settings,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { formatTaxDocument } from '@/lib/workspaces';

function formatCnpjInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function WorkspaceSwitcher() {
  const {
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    setCreateWorkspaceOpen,
  } = useLifeOs();

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuPresence = useAnimatedPresence(isOpen, 170);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const isBusiness = activeWorkspace.type === 'business';
  const personalList = workspaces.filter((w) => w.type === 'personal');
  const businessList = workspaces.filter((w) => w.type === 'business');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`Alternar workspace (atual: ${activeWorkspace.name})`}
        className={cn(
          'inline-flex h-9 max-w-[175px] cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-xs font-medium transition-colors sm:max-w-[220px]',
          isBusiness
            ? 'border-violet-500/35 bg-violet-500/10 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300'
            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
        )}
      >
        <span
          className={cn(
            'flex h-5 w-5 shrink-0 items-center justify-center rounded-md',
            isBusiness
              ? 'bg-violet-500/20 text-violet-700 dark:text-violet-200'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]',
          )}
        >
          {isBusiness ? (
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
        <span className="truncate">{activeWorkspace.name}</span>
        <span
          className={cn(
            'hidden shrink-0 rounded px-1 py-0.5 font-mono text-[9px] font-semibold uppercase sm:inline',
            isBusiness
              ? 'bg-violet-500/20 text-violet-700 dark:text-violet-200'
              : 'bg-[var(--bg-surface)] text-[var(--text-muted)]',
          )}
        >
          {isBusiness ? 'CNPJ' : 'CPF'}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {menuPresence.shouldRender && (
        <div
          role="menu"
          aria-label="Selecionar workspace"
          className={cn(
            'absolute left-0 top-[calc(100%+0.5rem)] z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-elevated)]',
            'origin-top-left transition-[opacity,transform] duration-[170ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
            menuPresence.isVisible
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0',
          )}
        >
          <p className="px-2.5 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Pessoal (CPF)
          </p>
          <div className="space-y-0.5">
            {personalList.map((ws) => {
              const selected = ws.id === activeWorkspace.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors',
                    selected
                      ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate">{ws.name}</span>
                      <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                        Conta individual
                      </span>
                    </span>
                  </span>
                  {selected && (
                    <Check className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="my-2 border-t border-[var(--border-subtle)]" />

          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Business (CNPJ)
            </p>
            {businessList.length > 0 && (
              <Badge tone="violet" className="px-1.5 py-0 text-[10px]">
                {businessList.length}
              </Badge>
            )}
          </div>

          {businessList.length === 0 ? (
            <p className="px-2.5 pb-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Separe caixa da empresa, centros de custo e convide sua equipe.
            </p>
          ) : (
            <div className="mb-1.5 space-y-0.5">
              {businessList.map((ws) => {
                const selected = ws.id === activeWorkspace.id;
                const formattedDoc = formatTaxDocument(ws.taxDocument);
                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveWorkspaceId(ws.id);
                      setIsOpen(false);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors',
                      selected
                        ? 'bg-violet-500/12 font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{ws.name}</span>
                        <span className="block truncate font-mono text-[10px] font-normal text-[var(--text-muted)]">
                          {formattedDoc ? formattedDoc : `${ws.memberCount}/${ws.seatLimit} assentos`}
                        </span>
                      </span>
                    </span>
                    {selected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
            {isBusiness && (
              <Link
                href="/settings/team"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Users className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <span>Equipe &amp; Assentos</span>
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                setCreateWorkspaceOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/10 dark:text-cyan-400"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Criar workspace Business</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function resolveWorkspaceLogo(ws: {
  logoUrl?: string | null;
  companyDomain?: string | null;
}): string | undefined {
  if (ws.logoUrl?.trim()) return ws.logoUrl.trim();
  const domain = ws.companyDomain?.trim().replace(/^https?:\/\//i, '').split('/')[0];
  if (domain && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  }
  return undefined;
}

function getWorkspaceInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'PJ'
  );
}

export function ProfileWorkspaceMenu({ isSettingsActive }: { isSettingsActive?: boolean }) {
  const {
    accountProfile,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    setCreateWorkspaceOpen,
  } = useLifeOs();

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuPresence = useAnimatedPresence(isOpen, 170);
  const isEn = accountProfile.language === 'en';

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const isBusiness = activeWorkspace.type === 'business';
  const personalList = workspaces.filter((w) => w.type === 'personal');
  const businessList = workspaces.filter((w) => w.type === 'business');
  const activeLogoSrc = isBusiness
    ? resolveWorkspaceLogo(activeWorkspace)
    : (accountProfile.avatarDataUrl ?? accountProfile.avatarUrl);
  const activeInitials = isBusiness
    ? getWorkspaceInitials(activeWorkspace.name)
    : accountProfile.avatarInitials;

  return (
    <div ref={containerRef} className="relative flex h-9 items-center">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`${accountProfile.displayName} · ${isBusiness ? `Business (${activeWorkspace.name})` : isEn ? 'Personal (CPF)' : 'Pessoal (CPF)'}`}
        title={`${accountProfile.displayName} · ${activeWorkspace.name}`}
        className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none"
      >
        <Avatar
          src={activeLogoSrc}
          initials={activeInitials}
          name={isBusiness ? activeWorkspace.name : accountProfile.displayName}
          size="sm"
          className={cn(
            'h-9 w-9',
            isSettingsActive &&
              'ring-2 ring-[var(--brand-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]',
            isBusiness &&
              !isSettingsActive &&
              'ring-2 ring-violet-500/60 ring-offset-2 ring-offset-[var(--bg-surface)]',
          )}
        />
        {isBusiness && (
          <span className="pointer-events-none absolute -right-1 -bottom-0.5 rounded-full bg-violet-600 px-1 py-[1px] font-mono text-[8px] leading-tight font-bold tracking-tight text-white shadow-xs ring-2 ring-[var(--bg-surface)]">
            CNPJ
          </span>
        )}
      </button>

      {menuPresence.shouldRender && (
        <div
          role="menu"
          aria-label={isEn ? 'Profile and Workspaces' : 'Perfil e Workspaces'}
          className={cn(
            'absolute right-0 top-[calc(100%+0.5rem)] z-40 w-[300px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]',
            'origin-top-right transition-[opacity,transform] duration-[170ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
            menuPresence.isVisible
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0',
          )}
        >
          {/* Cabeçalho da conta */}
          <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 px-3.5 py-3">
            <Avatar
              src={accountProfile.avatarDataUrl ?? accountProfile.avatarUrl}
              initials={accountProfile.avatarInitials}
              name={accountProfile.displayName}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {accountProfile.displayName}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={cn(
                    'inline-flex rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase',
                    isBusiness
                      ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
                  )}
                >
                  {isBusiness ? 'CNPJ' : 'CPF'}
                </span>
                <span className="truncate text-[11px] text-[var(--text-muted)]">
                  {activeWorkspace.name}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-2.5">
            {/* Pessoal (CPF) */}
            <div className="space-y-1">
              <p className="px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {isEn ? 'Personal (CPF)' : 'Pessoal (CPF)'}
              </p>
              <div className="space-y-1">
                {personalList.map((ws) => {
                  const selected = ws.id === activeWorkspace.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveWorkspaceId(ws.id);
                        setIsOpen(false);
                      }}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors',
                        selected
                          ? 'border-cyan-500/35 bg-cyan-500/10 font-semibold text-[var(--text-primary)]'
                          : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                            selected
                              ? 'bg-cyan-500/18 text-cyan-700 dark:text-cyan-300'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                          )}
                        >
                          <UserRound className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate">{ws.name}</span>
                          <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                            {isEn ? 'Individual account' : 'Conta individual'}
                          </span>
                        </span>
                      </span>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Business (CNPJ) */}
            <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="flex items-center justify-between px-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Business (CNPJ)
                </p>
                {businessList.length > 0 && (
                  <Badge tone="violet" className="px-1.5 py-0 text-[10px]">
                    {businessList.length}
                  </Badge>
                )}
              </div>

              {businessList.length === 0 ? (
                <p className="px-2 py-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {isEn
                    ? 'Separate company cash flow, cost centers, and invite your team.'
                    : 'Separe caixa da empresa, centros de custo e convide sua equipe.'}
                </p>
              ) : (
                <div className="space-y-1">
                  {businessList.map((ws) => {
                    const selected = ws.id === activeWorkspace.id;
                    const formattedDoc = formatTaxDocument(ws.taxDocument);
                    const wsLogo = resolveWorkspaceLogo(ws);
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveWorkspaceId(ws.id);
                          setIsOpen(false);
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors',
                          selected
                            ? 'border-violet-500/40 bg-violet-500/12 font-semibold text-[var(--text-primary)]'
                            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {wsLogo ? (
                            <Avatar
                              src={wsLogo}
                              initials={getWorkspaceInitials(ws.name)}
                              name={ws.name}
                              size="sm"
                              className="h-8 w-8 rounded-xl"
                            />
                          ) : (
                            <span
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-[11px] font-bold',
                                selected
                                  ? 'bg-violet-500/20 text-violet-700 dark:text-violet-300'
                                  : 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
                              )}
                            >
                              {getWorkspaceInitials(ws.name)}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate">{ws.name}</span>
                            <span className="block truncate font-mono text-[10px] font-normal text-[var(--text-muted)]">
                              {formattedDoc
                                ? formattedDoc
                                : `${ws.memberCount}/${ws.seatLimit} ${isEn ? 'seats' : 'assentos'}`}
                            </span>
                          </span>
                        </span>
                        {selected && (
                          <Check
                            className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ações de rodapé */}
            <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] md:hidden"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <span>{isEn ? 'Settings' : 'Configurações'}</span>
              </Link>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  setCreateWorkspaceOpen(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/10 dark:text-cyan-400"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isEn ? 'Create Business workspace' : 'Criar workspace Business'}
                </span>
              </button>

              {isBusiness && (
                <Link
                  href="/settings/team"
                  role="menuitem"
                  onClick={() => setIsOpen(false)}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <Users
                    className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400"
                    aria-hidden="true"
                  />
                  <span>{isEn ? 'Team & Seats' : 'Equipe & Assentos'}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CreateWorkspaceModal() {
  const { isCreateWorkspaceOpen, setCreateWorkspaceOpen } = useLifeOs();
  const { shouldRender, isVisible } = useAnimatedPresence(isCreateWorkspaceOpen, 190);
  if (!shouldRender || typeof document === 'undefined') return null;
  return createPortal(
    <CreateWorkspaceDialog
      isVisible={isVisible}
      onClose={() => setCreateWorkspaceOpen(false)}
    />,
    document.body,
  );
}

function CreateWorkspaceDialog({
  isVisible,
  onClose,
}: {
  isVisible: boolean;
  onClose: () => void;
}) {
  const { createBusinessWorkspace } = useLifeOs();
  const [name, setName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [seatLimit, setSeatLimit] = useState('10');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => nameRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await createBusinessWorkspace({
        name,
        taxDocument: cnpj.trim() || undefined,
        seatLimit: Number(seatLimit) || 10,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4',
        !isVisible && 'pointer-events-none',
      )}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        onSubmit={(e) => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-label="Criar workspace Business"
        className={cn(
          'relative z-10 w-full max-w-md space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl',
          'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.97] opacity-0',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-700 dark:text-violet-300">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Criar workspace Business
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Separe finanças da empresa (CNPJ), centros de custo e assentos da equipe.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="ws-biz-name"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Nome da empresa / projeto *
            </label>
            <Input
              ref={nameRef}
              id="ws-biz-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Studio Horizonte LTDA"
            />
          </div>

          <div>
            <label
              htmlFor="ws-biz-cnpj"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              CNPJ (opcional)
            </label>
            <Input
              id="ws-biz-cnpj"
              type="text"
              inputMode="numeric"
              value={cnpj}
              onChange={(e) => setCnpj(formatCnpjInput(e.target.value))}
              placeholder="00.000.000/0001-00"
              className="font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="ws-biz-seats"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Capacidade inicial de assentos
            </label>
            <Select
              id="ws-biz-seats"
              value={seatLimit}
              onChange={(e) => setSeatLimit(e.target.value)}
            >
              <option value="3">Starter — até 3 assentos</option>
              <option value="10">Team — até 10 assentos</option>
              <option value="25">Scale — até 25 assentos</option>
            </Select>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isSubmitting || name.trim().length < 2}
            icon={
              isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Building2 className="h-3.5 w-3.5" />
              )
            }
          >
            {isSubmitting ? 'Criando…' : 'Criar workspace'}
          </Button>
        </div>
      </form>
    </div>
  );
}
