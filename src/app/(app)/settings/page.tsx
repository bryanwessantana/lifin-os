'use client';

import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  Check,
  ImageUp,
  Languages,
  Loader2,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { AVATAR_ACCEPTED_TYPES, deriveInitials, processAvatarFile } from '@/lib/avatar';
import { describeSession } from '@/lib/authProviders';
import { cn } from '@/lib/cn';
import { formatDateTimeBR } from '@/lib/format';
import { t, type AppLanguage } from '@/lib/i18n';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';

export default function ConfiguracoesPerfilPage() {
  const router = useRouter();
  const {
    accountProfile,
    updateAccountProfile,
    authSession,
    isCloudSession,
    logout,
    resetAllLocalData,
  } = useLifeOs();

  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isProcessing, setProcessing] = useState(false);
  const [isDragging, setDragging] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const photoModalPresence = useAnimatedPresence(photoModalOpen, 180);

  // Exclusão permanente da conta (Zona de Perigo)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const deleteModalPresence = useAnimatedPresence(deleteModalOpen, 180);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const lang = accountProfile.language ?? 'pt-BR';
  const isEn = lang === 'en';
  const avatarSrc = accountProfile.avatarDataUrl ?? accountProfile.avatarUrl;
  const hasCustomPhoto = Boolean(avatarSrc);

  const accountEmail = authSession.email?.trim() ?? '';
  const normalizedDeleteConfirm = deleteConfirmInput.trim().toLowerCase();
  const canConfirmAccountDeletion =
    normalizedDeleteConfirm === 'excluir' ||
    normalizedDeleteConfirm === 'delete' ||
    (accountEmail.length > 0 && normalizedDeleteConfirm === accountEmail.toLowerCase());

  const handlePermanentAccountDelete = async () => {
    if (!canConfirmAccountDeletion || isDeletingAccount) return;
    setDeleteError(null);
    setIsDeletingAccount(true);
    try {
      if (isCloudSession) {
        const res = await fetch('/api/account', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmation: deleteConfirmInput.trim() }),
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { message?: string } | null;
          throw new Error(
            payload?.message ?? 'Não foi possível excluir sua conta agora. Tente novamente.',
          );
        }
      }

      // Limpa resíduos locais do navegador antes de sair
      try {
        resetAllLocalData();
        if (typeof window !== 'undefined') {
          const keysToRemove: string[] = [];
          for (let i = 0; i < window.localStorage.length; i += 1) {
            const k = window.localStorage.key(i);
            if (k && k.startsWith('lifin-os:')) {
              keysToRemove.push(k);
            }
          }
          keysToRemove.forEach((k) => window.localStorage.removeItem(k));
        }
      } catch {
        // ignore storage errors
      }

      if (!isCloudSession) {
        logout();
      }
      setDeleteModalOpen(false);
      router.replace('/');
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Erro inesperado ao excluir sua conta.',
      );
      setIsDeletingAccount(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setProcessing(true);
    try {
      const dataUrl = await processAvatarFile(file);
      updateAccountProfile({ avatarDataUrl: dataUrl, avatarUrl: dataUrl });
      setPhotoModalOpen(false);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not process the image.'
            : 'Não foi possível processar a imagem.',
      );
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const handleRemovePhoto = () => {
    setPhotoError(null);
    updateAccountProfile({ avatarDataUrl: undefined, avatarUrl: undefined });
  };

  const sessionText =
    isCloudSession && authSession.email
      ? `${describeSession(authSession)} · ${authSession.email}`
      : describeSession(authSession);

  const lastLogin = authSession.lastLoginAt
    ? formatDateTimeBR(authSession.lastLoginAt, accountProfile.timezone)
    : null;

  return (
    <>
      <Card className="animate-fade-in">
        <CardHeader
          icon={<UserRound />}
          title={t(lang, 'settings.tab.account')}
          description={
            isEn
              ? 'Identity, language, timezone, and core account preferences.'
              : 'Identidade, idioma, fuso horário e preferências básicas da conta.'
          }
          actions={
            <Badge tone={isCloudSession ? 'emerald' : 'neutral'}>
              <ShieldCheck />
              {isCloudSession ? 'Neon Sync' : describeSession(authSession)}
            </Badge>
          }
        />

        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {/* Foto de perfil — apenas a foto, lixeira no canto (se houver foto) e câmera no hover */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'grid grid-cols-1 gap-4 px-[var(--space-card)] py-5 transition-colors sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6',
              isDragging && 'bg-cyan-500/5',
            )}
          >
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isEn ? 'Profile photo' : 'Foto de perfil'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Hover or tap the photo to add or change it. PNG, JPG, or WEBP up to 5 MB.'
                  : 'Passe o mouse ou toque na foto para adicionar ou alterar. PNG, JPG ou WEBP até 5 MB.'}
              </p>
            </div>

            <div className="flex flex-col items-start gap-2">
              <div className="relative inline-flex">
                <button
                  type="button"
                  onClick={() => {
                    setPhotoError(null);
                    setPhotoModalOpen(true);
                  }}
                  aria-label={
                    hasCustomPhoto
                      ? isEn
                        ? 'Edit or change profile photo'
                        : 'Editar ou trocar foto de perfil'
                      : isEn
                        ? 'Add profile photo'
                        : 'Adicionar foto de perfil'
                  }
                  className="group relative inline-flex cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
                >
                  <Avatar
                    src={avatarSrc}
                    initials={accountProfile.avatarInitials}
                    name={accountProfile.displayName}
                    size="lg"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/55 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    <Camera className="h-5 w-5" />
                  </span>
                </button>

                {hasCustomPhoto && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    aria-label={isEn ? 'Remove profile photo' : 'Remover foto de perfil'}
                    title={isEn ? 'Remove photo' : 'Remover foto'}
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-rose-600 shadow-sm transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <input
                ref={fileRef}
                type="file"
                accept={AVATAR_ACCEPTED_TYPES.join(',')}
                className="sr-only"
                onChange={(e) => void handleFile(e.target.files?.[0])}
                aria-label={isEn ? 'Select profile photo' : 'Selecionar foto de perfil'}
              />

              {photoError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {photoError}
                </p>
              )}
            </div>
          </div>

          {/* Nome de exibição */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {isEn ? 'Display name' : 'Nome de exibição'}
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Shown in the top bar greeting and workspace invitations.'
                  : 'Usado na saudação da barra superior e nos convites de workspace.'}
              </p>
            </div>
            <div className="max-w-md">
              <Input
                id="profile-name"
                type="text"
                value={accountProfile.displayName}
                onChange={(e) => updateAccountProfile({ displayName: e.target.value })}
              />
            </div>
          </div>

          {/* Iniciais */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="profile-initials"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {isEn ? 'Initials' : 'Iniciais'}
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Displayed on your avatar when no photo is set.'
                  : 'Exibidas no avatar quando não há foto definida.'}
              </p>
            </div>
            <div className="flex max-w-xs items-center gap-2">
              <Input
                id="profile-initials"
                type="text"
                maxLength={3}
                value={accountProfile.avatarInitials}
                onChange={(e) =>
                  updateAccountProfile({ avatarInitials: e.target.value.toUpperCase() })
                }
                className="font-mono uppercase"
              />
              <Button
                variant="outline"
                size="icon"
                title={isEn ? 'Generate from display name' : 'Gerar a partir do nome'}
                aria-label={isEn ? 'Generate initials from name' : 'Gerar iniciais a partir do nome'}
                onClick={() =>
                  updateAccountProfile({
                    avatarInitials: deriveInitials(accountProfile.displayName),
                  })
                }
                icon={<Check className="h-4 w-4" />}
              />
            </div>
          </div>

          {/* Idioma do sistema */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="profile-lang"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]"
              >
                <Languages className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                {t(lang, 'common.language')}
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {t(lang, 'common.languageHint')}
              </p>
            </div>
            <div className="max-w-md">
              <Select
                id="profile-lang"
                value={lang}
                onChange={(e) =>
                  updateAccountProfile({ language: e.target.value as AppLanguage })
                }
              >
                <option value="pt-BR">Português (Brasil) — PT-BR</option>
                <option value="en">English (US) — EN</option>
              </Select>
            </div>
          </div>

          {/* Fuso horário */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="profile-tz"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {isEn ? 'Timezone' : 'Fuso horário'}
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Controls day rollover for habits, due dates, and timestamps.'
                  : 'Define a virada de dia em hábitos, vencimentos e datas.'}
              </p>
            </div>
            <div className="max-w-md">
              <Select
                id="profile-tz"
                value={accountProfile.timezone}
                onChange={(e) => updateAccountProfile({ timezone: e.target.value })}
              >
                <option value="America/Sao_Paulo">America/Sao_Paulo (BRT)</option>
                <option value="America/Manaus">America/Manaus (AMT)</option>
                <option value="UTC">UTC</option>
              </Select>
            </div>
          </div>

          {/* Moeda padrão */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="profile-currency"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {isEn ? 'Default currency' : 'Moeda padrão'}
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Used to format amounts and financial reports.'
                  : 'Formatação de valores e relatórios financeiros.'}
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="profile-currency"
                type="text"
                readOnly
                value={accountProfile.currency}
                className="font-mono"
              />
            </div>
          </div>

          {/* Zona de restauração */}
          <div className="grid grid-cols-1 gap-3 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isEn ? 'Local data' : 'Dados locais'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Restores local records in this browser back to their initial state.'
                  : 'Restaura os registros locais deste navegador para o estado inicial.'}
              </p>
            </div>
            <div className="space-y-2">
              {!confirmResetAll ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmResetAll(true)}
                  icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {isEn ? 'Reset local data' : 'Restaurar dados locais'}
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    className="bg-rose-600 text-white hover:bg-rose-500 dark:text-white"
                    onClick={() => {
                      resetAllLocalData();
                      setConfirmResetAll(false);
                      setResetNotice(
                        isEn
                          ? 'Local data for this account was restored to defaults (undo with Ctrl/Cmd+Z).'
                          : 'Dados locais desta conta foram restaurados para o padrão (desfazível com Ctrl/Cmd+Z).',
                      );
                    }}
                  >
                    {isEn ? 'Confirm reset' : 'Confirmar reset'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmResetAll(false)}>
                    {t(lang, 'common.cancel')}
                  </Button>
                </div>
              )}
              {resetNotice && (
                <p role="status" className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {resetNotice}
                </p>
              )}
            </div>
          </div>

          {/* Rodapé de Sessão dedicado */}
          <div className="flex flex-col gap-3 bg-[var(--bg-elevated)]/60 px-[var(--space-card)] py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)]">{sessionText}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                {lastLogin
                  ? isEn
                    ? `Last sign-in on ${lastLogin}`
                    : `Último acesso em ${lastLogin}`
                  : isCloudSession
                    ? isEn
                      ? 'Secure session via httpOnly cookie'
                      : 'Sessão segura via cookie httpOnly'
                    : isEn
                      ? 'Local session without cloud sync'
                      : 'Sessão local sem sincronização na nuvem'}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link href="/login" className={buttonClasses('secondary', 'sm')}>
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                {authSession.isAuthenticated
                  ? t(lang, 'common.switchAccount')
                  : t(lang, 'common.signIn')}
              </Link>
              {authSession.isAuthenticated && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={logout}
                  className="border-rose-500/35 text-rose-600 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                  icon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {t(lang, 'common.signOut')}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Zona de Perigo — Exclusão permanente da conta */}
      <Card className="mt-5 border-rose-500/25 animate-fade-in">
        <CardContent className="flex flex-col gap-4 p-[var(--space-card)] sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                {isEn ? 'Danger Zone' : 'Zona de Perigo'}
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {isEn
                ? 'Permanently deletes your account, financial records, goals, routine, owned workspaces, and revokes connected OAuth tokens. This action cannot be undone.'
                : 'Exclui permanentemente sua conta, todos os dados financeiros, metas, rotina, workspaces próprios e revoga os tokens OAuth conectados. Esta ação não pode ser desfeita.'}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDeleteConfirmInput('');
              setDeleteError(null);
              setDeleteModalOpen(true);
            }}
            className="shrink-0 border-rose-500/40 text-rose-600 hover:border-rose-500/60 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
            icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {isEn ? 'Delete account permanently' : 'Excluir conta permanentemente'}
          </Button>
        </CardContent>
      </Card>

      {/* Modal de confirmação dupla para exclusão permanente da conta */}
      {deleteModalPresence.shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={cn(
              'fixed inset-0 z-50 flex items-center justify-center p-4',
              !deleteModalPresence.isVisible && 'pointer-events-none',
            )}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !isDeletingAccount) setDeleteModalOpen(false);
            }}
          >
            <div
              className={cn(
                'fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200',
                deleteModalPresence.isVisible ? 'opacity-100' : 'opacity-0',
              )}
              onClick={() => {
                if (!isDeletingAccount) setDeleteModalOpen(false);
              }}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-modal-title"
              className={cn(
                'relative z-10 w-full max-w-md space-y-5 rounded-2xl border border-rose-500/30 bg-[var(--bg-surface)] p-6 shadow-2xl transition-[opacity,transform] duration-200',
                deleteModalPresence.isVisible
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-2 scale-[0.97] opacity-0',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="delete-account-modal-title"
                      className="text-base font-semibold text-[var(--text-primary)]"
                    >
                      {isEn ? 'Delete account permanently' : 'Excluir conta permanentemente'}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {isEn
                        ? 'All your transactions, goals, routine, history, and OAuth integrations will be permanently erased.'
                        : 'Todos os seus lançamentos, metas, rotina, histórico e integrações OAuth serão apagados de forma irreversível.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                  aria-label={t(lang, 'common.close')}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-40"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="delete-account-confirm-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'To confirm, type ' : 'Para confirmar, digite '}
                  <strong className="font-mono font-semibold text-[var(--text-primary)]">
                    {isEn ? 'DELETE' : 'EXCLUIR'}
                  </strong>
                  {accountEmail ? (
                    <>
                      {isEn ? ' or your email ' : ' ou seu e-mail '}
                      <strong className="font-mono font-semibold text-[var(--text-primary)]">
                        {accountEmail}
                      </strong>
                    </>
                  ) : null}
                  :
                </label>
                <Input
                  id="delete-account-confirm-input"
                  type="text"
                  autoFocus
                  disabled={isDeletingAccount}
                  placeholder={
                    accountEmail
                      ? `${isEn ? 'DELETE' : 'EXCLUIR'} ${isEn ? 'or' : 'ou'} ${accountEmail}`
                      : isEn
                        ? 'DELETE'
                        : 'EXCLUIR'
                  }
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canConfirmAccountDeletion) {
                      e.preventDefault();
                      void handlePermanentAccountDelete();
                    }
                  }}
                />
              </div>

              {deleteError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  {deleteError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isDeletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                >
                  {t(lang, 'common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={!canConfirmAccountDeletion || isDeletingAccount}
                  onClick={() => void handlePermanentAccountDelete()}
                  className="bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-600/40 dark:text-white"
                  icon={
                    isDeletingAccount ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )
                  }
                >
                  {isDeletingAccount
                    ? isEn
                      ? 'Deleting…'
                      : 'Excluindo…'
                    : isEn
                      ? 'Confirm deletion'
                      : 'Confirmar exclusão'}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal limpo de gestão da foto de perfil */}
      {photoModalPresence.shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={cn(
              'fixed inset-0 z-50 flex items-center justify-center p-4',
              !photoModalPresence.isVisible && 'pointer-events-none',
            )}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPhotoModalOpen(false);
            }}
          >
            <div
              className={cn(
                'fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-200',
                photoModalPresence.isVisible ? 'opacity-100' : 'opacity-0',
              )}
              onClick={() => setPhotoModalOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isEn ? 'Profile photo' : 'Foto de perfil'}
              className={cn(
                'relative z-10 w-full max-w-sm space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl transition-[opacity,transform] duration-200',
                photoModalPresence.isVisible
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-2 scale-[0.97] opacity-0',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {isEn ? 'Profile photo' : 'Foto de perfil'}
                </h2>
                <button
                  type="button"
                  onClick={() => setPhotoModalOpen(false)}
                  aria-label={t(lang, 'common.close')}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 px-4 py-6 text-center transition-colors',
                  isDragging && 'border-cyan-500 bg-cyan-500/8',
                )}
              >
                <Avatar
                  src={avatarSrc}
                  initials={accountProfile.avatarInitials}
                  name={accountProfile.displayName}
                  size="xl"
                />
                <p className="text-xs text-[var(--text-muted)]">
                  {isEn
                    ? 'Drag an image here or choose one from your device (PNG, JPG, or WEBP up to 5 MB).'
                    : 'Arraste uma imagem aqui ou escolha do seu dispositivo (PNG, JPG ou WEBP até 5 MB).'}
                </p>
              </div>

              {photoError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {photoError}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={isProcessing}
                  onClick={() => fileRef.current?.click()}
                  icon={<ImageUp className="h-4 w-4" aria-hidden="true" />}
                >
                  {isProcessing
                    ? isEn
                      ? 'Processing…'
                      : 'Processando…'
                    : hasCustomPhoto
                      ? isEn
                        ? 'Change photo'
                        : 'Trocar foto'
                      : isEn
                        ? 'Add photo'
                        : 'Adicionar foto'}
                </Button>
                {hasCustomPhoto && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full border-rose-500/35 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    onClick={() => {
                      handleRemovePhoto();
                      setPhotoModalOpen(false);
                    }}
                    icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  >
                    {isEn ? 'Remove current photo' : 'Remover foto atual'}
                  </Button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
