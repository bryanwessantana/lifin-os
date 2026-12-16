'use client';

import {
  Camera,
  Check,
  Globe,
  ImageUp,
  LogIn,
  LogOut,
  RotateCcw,
  Trash2,
  UserRound,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type DragEvent } from 'react';
import { ExcelImporterCard } from '@/components/finance/ExcelImporterCard';
import { JsonBackupCard } from '@/components/config/JsonBackupCard';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { useLifeOs } from '@/context/LifeOsContext';
import { AVATAR_ACCEPTED_TYPES, deriveInitials, processAvatarFile } from '@/lib/avatar';
import { describeSession } from '@/lib/authProviders';
import { cn } from '@/lib/cn';

const inputClass =
  'h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none';

export default function ConfiguracoesPerfilPage() {
  const { accountProfile, updateAccountProfile, authSession, logout, resetAllLocalData } = useLifeOs();

  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isProcessing, setProcessing] = useState(false);
  const [isDragging, setDragging] = useState(false);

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

  const sessionText = describeSession(authSession);

  return (
    <>
      <Card className="animate-fade-in">
        <CardHeader
          icon={<UserRound />}
          title="Conta & perfil"
          description={sessionText}
          actions={
            <>
              <Link href="/login" className={buttonClasses('secondary', 'sm')}>
                <LogIn className="h-4 w-4" />
                {authSession.isAuthenticated ? 'Trocar conta' : 'Entrar'}
              </Link>
              {authSession.isAuthenticated && (
                <Button variant="outline" size="sm" onClick={logout} icon={<LogOut className="h-4 w-4" />}>
                  Sair
                </Button>
              )}
            </>
          }
        />

        <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_1fr] lg:gap-8">
          {/* Foto de perfil */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex flex-col items-center gap-4 rounded-2xl border border-dashed p-5 text-center transition-colors',
              isDragging ? 'border-cyan-500 bg-cyan-500/5' : 'border-[var(--border-subtle)]',
            )}
          >
            <div className="relative">
              <Avatar src={avatarSrc} initials={accountProfile.avatarInitials} name={accountProfile.displayName} size="xl" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Alterar foto de perfil"
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-cyan-600 text-white shadow-md ring-2 ring-[var(--bg-surface)] transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Foto de perfil</p>
              <p className="text-[11px] text-[var(--text-muted)]">PNG, JPG, WEBP ou GIF até 5 MB. Recortada em 256×256.</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={AVATAR_ACCEPTED_TYPES.join(',')}
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
              aria-label="Selecionar foto de perfil"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={isProcessing} icon={<ImageUp className="h-4 w-4" />}>
                {isProcessing ? 'Processando…' : avatarSrc ? 'Trocar' : 'Enviar foto'}
              </Button>
              {accountProfile.avatarDataUrl && (
                <Button variant="ghost" size="sm" onClick={() => updateAccountProfile({ avatarDataUrl: undefined })} icon={<Trash2 className="h-4 w-4" />}>
                  Remover
                </Button>
              )}
            </div>
            {photoError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {photoError}
              </p>
            )}
            <Badge tone="neutral">Salva só neste navegador</Badge>
          </div>

          {/* Dados */}
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Nome de exibição
              </label>
              <input
                id="profile-name"
                type="text"
                value={accountProfile.displayName}
                onChange={(e) => updateAccountProfile({ displayName: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="profile-initials" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Iniciais (sem foto)
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-initials"
                  type="text"
                  maxLength={3}
                  value={accountProfile.avatarInitials}
                  onChange={(e) => updateAccountProfile({ avatarInitials: e.target.value.toUpperCase() })}
                  className={`${inputClass} font-mono uppercase`}
                />
                <Button
                  variant="outline"
                  size="icon"
                  title="Gerar a partir do nome"
                  aria-label="Gerar iniciais a partir do nome"
                  onClick={() => updateAccountProfile({ avatarInitials: deriveInitials(accountProfile.displayName) })}
                  icon={<Check className="h-4 w-4" />}
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-tz" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" /> Fuso horário
              </label>
              <select
                id="profile-tz"
                value={accountProfile.timezone}
                onChange={(e) => updateAccountProfile({ timezone: e.target.value })}
                className={inputClass}
              >
                <option value="America/Sao_Paulo">America/Sao_Paulo (BRT)</option>
                <option value="America/Manaus">America/Manaus (AMT)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div>
              <label htmlFor="profile-currency" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Moeda padrão
              </label>
              <input id="profile-currency" type="text" readOnly value={accountProfile.currency} className={`${inputClass} font-mono text-[var(--text-muted)]`} />
            </div>

            <div className="flex flex-col justify-end">
              {!confirmResetAll ? (
                <Button variant="danger" onClick={() => setConfirmResetAll(true)} icon={<RotateCcw className="h-4 w-4" />}>
                  Restaurar tudo
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="danger"
                    className="flex-1 bg-rose-600 text-white hover:bg-rose-500 dark:text-white"
                    onClick={() => {
                      resetAllLocalData();
                      setConfirmResetAll(false);
                    }}
                  >
                    Confirmar reset
                  </Button>
                  <Button variant="outline" onClick={() => setConfirmResetAll(false)}>
                    Cancelar
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <ExcelImporterCard />

      <JsonBackupCard />
    </>
  );
}
