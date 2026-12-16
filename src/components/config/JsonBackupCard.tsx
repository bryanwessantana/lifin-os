'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { useLifeOs } from '@/context/LifeOsContext';
import { getTodayInTimezone } from '@/lib/dateUtils';
import {
  parseJsonBackup,
  type LifeOsJsonBackup,
} from '@/lib/jsonBackup';

export function JsonBackupCard() {
  const { exportFullBackupJson, importFullBackupJson, accountProfile } =
    useLifeOs();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    backup: LifeOsJsonBackup;
    summary: {
      monthsCount: number;
      goalsCount: number;
      habitsCount: number;
      weeklyTasksCount: number;
    };
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const handleExport = () => {
    const backup = exportFullBackupJson();
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const today = getTodayInTimezone(accountProfile.timezone);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifin-os-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'success',
      text: `Backup lifin-os-backup-${today}.json exportado.`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setPendingBackup(null);

    try {
      const text = await file.text();
      const parsed = parseJsonBackup(text);
      if (!parsed.ok) {
        setStatusMessage({ type: 'error', text: parsed.error });
        return;
      }
      setPendingBackup({
        fileName: file.name,
        backup: parsed.backup,
        summary: parsed.summary,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Não foi possível ler o arquivo selecionado.',
      });
    }
  };

  const confirmImport = (mode: 'merge' | 'replace') => {
    if (!pendingBackup) return;
    importFullBackupJson(pendingBackup.backup, mode);
    setStatusMessage({
      type: 'success',
      text:
        mode === 'replace'
          ? `Backup "${pendingBackup.fileName}" restaurado (substituindo dados atuais).`
          : `Backup "${pendingBackup.fileName}" mesclado aos dados atuais.`,
    });
    setPendingBackup(null);
  };

  return (
    <Card>
      <CardHeader
        icon={<FileJson />}
        title="Backup Completo em JSON"
        description={
          <>
            Exporte todo o estado local (finanças, rotina, histórico semanal e preferências) ou restaure a partir de um arquivo <code>.json</code>.
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExport}
              icon={<Download className="h-4 w-4" />}
            >
              Exportar .json
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              icon={<Upload className="h-4 w-4" />}
            >
              Importar .json
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              aria-label="Selecionar arquivo de backup JSON"
              className="hidden"
            />
          </div>
        }
      />

      <CardContent className="space-y-3">
        {statusMessage && (
          <div
            role={statusMessage.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              statusMessage.type === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {statusMessage.type === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {pendingBackup && (
          <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Confirmar restauração de {pendingBackup.fileName}
                </p>
                <p className="text-[var(--text-secondary)]">
                  Conteúdo validado: {pendingBackup.summary.monthsCount} meses ·{' '}
                  {pendingBackup.summary.goalsCount} metas ·{' '}
                  {pendingBackup.summary.habitsCount} hábitos ·{' '}
                  {pendingBackup.summary.weeklyTasksCount} tarefas semanais.
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Substituir cria um backup automático antes de aplicar e pode ser desfeito com Ctrl/Cmd+Z.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar prévia de backup"
                onClick={() => setPendingBackup(null)}
                className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => confirmImport('merge')}
              >
                Mesclar sem apagar atuais
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => confirmImport('replace')}
              >
                Restaurar (substituir atuais)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPendingBackup(null)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
