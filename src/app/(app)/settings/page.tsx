'use client';

import {
  Camera,
  Check,
  ImageUp,
  Languages,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type DragEvent } from 'react';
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

export default function ConfiguracoesPerfilPage() {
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

  const lang = accountProfile.language ?? 'pt-BR';
  const avatarSrc = accountProfile.avatarDataUrl ?? accountProfile.avatarUrl;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setProcessing(true);
    try {
      const dataUrl = await processAvatarFile(file);
      updateAccountProfile({ avatarDataUrl: dataUrl });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Não foi possível processar a imagem.');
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

  const sessionText =
    isCloudSession && authSession.email
      ? `${describeSession(authSession)} · ${authSession.email}`
      : describeSession(authSession);

  const lastLogin = authSession.lastLoginAt
    ? formatDateTimeBR(authSession.lastLoginAt, accountProfile.timezone)
    : null;

  return (
    <Card className="animate-fade-in">
      <CardHeader
        icon={<UserRound />}
        title={t(lang, 'settings.tab.account')}
        description="Identidade, idioma, fuso horário e preferências básicas da conta."
        actions={
          <Badge tone={isCloudSession ? 'emerald' : 'neutral'}>
            <ShieldCheck />
            {isCloudSession ? 'Neon Sync' : describeSession(authSession)}
          </Badge>
        }
      />

      <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
        {/* Foto de perfil */}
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
            <p className="text-sm font-medium text-[var(--text-primary)]">Foto de perfil</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              PNG, JPG, WEBP ou GIF até 5 MB. Recortada automaticamente em 256×256.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="relative">
              <Avatar
                src={avatarSrc}
                initials={accountProfile.avatarInitials}
                name={accountProfile.displayName}
                size="lg"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Alterar foto de perfil"
                className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#111827] text-white shadow-sm ring-2 ring-[var(--bg-surface)] transition-colors hover:bg-[#1f2937] dark:bg-cyan-500 dark:text-slate-950"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept={AVATAR_ACCEPTED_TYPES.join(',')}
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
              aria-label="Selecionar foto de perfil"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={isProcessing}
                icon={<ImageUp className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {isProcessing ? 'Processando…' : avatarSrc ? 'Trocar foto' : 'Enviar foto'}
              </Button>
              {avatarSrc && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    updateAccountProfile({ avatarDataUrl: undefined, avatarUrl: undefined })
                  }
                  icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Remover
                </Button>
              )}
            </div>

            {photoError && (
              <p role="alert" className="w-full text-xs font-medium text-rose-600 dark:text-rose-400">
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
              Nome de exibição
            </label>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Usado na saudação da barra superior e no menu lateral.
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
              Iniciais
            </label>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Exibidas no avatar quando não há foto definida.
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
              title="Gerar a partir do nome"
              aria-label="Gerar iniciais a partir do nome"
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
              Fuso horário
            </label>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Define a virada de dia em hábitos, vencimentos e datas.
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
              Moeda padrão
            </label>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Formatação de valores e relatórios financeiros.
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
            <p className="text-sm font-medium text-[var(--text-primary)]">Dados locais</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Restaura os registros locais deste navegador para o estado inicial.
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
                Restaurar dados locais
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
                      'Dados locais desta conta foram restaurados para o padrão (desfazível com Ctrl/Cmd+Z).',
                    );
                  }}
                >
                  Confirmar reset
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

        {/* Rodapé de Sessão dedicado (separado das ações de edição) */}
        <div className="flex flex-col gap-3 bg-[var(--bg-elevated)]/60 px-[var(--space-card)] py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">{sessionText}</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
              {lastLogin
                ? `Último acesso em ${lastLogin}`
                : isCloudSession
                  ? 'Sessão segura via cookie httpOnly'
                  : 'Sessão local sem sincronização na nuvem'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href="/login" className={buttonClasses('secondary', 'sm')}>
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {authSession.isAuthenticated
                ? t(lang, 'common.switchAccount')
                : t(lang, 'common.signIn')}
            </Link>
            {authSession.isAuthenticated && (
              <Button
                variant="outline"
                size="sm"
                onClick={logout}
                icon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {t(lang, 'common.signOut')}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
