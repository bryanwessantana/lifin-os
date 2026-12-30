'use client';

import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Landmark,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { LocalToCloudMigrationCard } from '@/components/config/LocalToCloudMigrationCard';
import { ExcelImporterCard } from '@/components/finance/ExcelImporterCard';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import { describeSession } from '@/lib/authProviders';
import { getTodayInTimezone } from '@/lib/dateUtils';
import { formatPercent } from '@/lib/format';
import { parseJsonBackup, type LifeOsJsonBackup } from '@/lib/jsonBackup';
import { estimateStorageUsage, formatBytes } from '@/lib/metrics';
import { getMonthDataStatus } from '@/lib/months';
import { readLocalStorageEntries } from '@/lib/storage';
import { useClientValue } from '@/lib/useClientValue';
import type { MonthKey } from '@/types/finance';

export default function ConfiguracoesDadosPage() {
  const {
    financeData,
    isCloudSession,
    authSession,
    exportFullBackupJson,
    importFullBackupJson,
    accountProfile,
  } = useLifeOs();

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const [showExcelPanel, setShowExcelPanel] = useState(false);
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
  const [jsonStatus, setJsonStatus] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const usageKey = useClientValue(() => {
    const u = estimateStorageUsage(readLocalStorageEntries());
    return `${u.bytes}:${u.keys}`;
  }, '0:0');

  const usage = useMemo(() => {
    const [bytes, keys] = usageKey.split(':').map(Number);
    const base = estimateStorageUsage([]);
    return {
      ...base,
      bytes,
      keys,
      percent: Math.round((bytes / base.quotaBytes) * 1000) / 10,
    };
  }, [usageKey]);

  const monthsWithData = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  const handleExportJson = () => {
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
    setJsonStatus({
      type: 'success',
      text: `Backup lifin-os-backup-${today}.json baixado com sucesso.`,
    });
  };

  const handleJsonFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setJsonStatus(null);
    setPendingBackup(null);

    try {
      const text = await file.text();
      const parsed = parseJsonBackup(text);
      if (!parsed.ok) {
        setJsonStatus({ type: 'error', text: parsed.error });
        return;
      }
      setPendingBackup({
        fileName: file.name,
        backup: parsed.backup,
        summary: parsed.summary,
      });
    } catch {
      setJsonStatus({
        type: 'error',
        text: 'Não foi possível ler o arquivo JSON selecionado.',
      });
    }
  };

  const confirmJsonImport = (mode: 'merge' | 'replace') => {
    if (!pendingBackup) return;
    importFullBackupJson(pendingBackup.backup, mode);
    setJsonStatus({
      type: 'success',
      text:
        mode === 'replace'
          ? `Backup "${pendingBackup.fileName}" restaurado com sucesso.`
          : `Backup "${pendingBackup.fileName}" mesclado aos dados atuais.`,
    });
    setPendingBackup(null);
  };

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      {/* Resumo de Armazenamento, Meses Alocados e Origem */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          label="Armazenamento local"
          icon={<HardDrive />}
          tone={usage.percent > 80 ? 'rose' : usage.percent > 50 ? 'amber' : 'cyan'}
          value={formatBytes(usage.bytes)}
          progress={Math.max(usage.percent, usage.bytes > 0 ? 1 : 0)}
          hint={`${usage.keys} chaves · ${formatPercent(usage.percent)} de ~5 MB`}
        />
        <StatTile
          label="Meses alocados"
          icon={<CalendarRange />}
          tone="violet"
          value={monthsWithData}
          hint="Com lançamentos ou planejados"
        />
        <StatTile
          label="Origem dos dados"
          icon={isCloudSession ? <Cloud /> : <Database />}
          tone={isCloudSession ? 'emerald' : 'neutral'}
          value={isCloudSession ? 'Neon Sync' : 'Local / Demo'}
          hint={describeSession(authSession)}
        />
      </div>

      {/* Feedback e prévia de importação JSON */}
      {jsonStatus && (
        <div
          role={jsonStatus.type === 'error' ? 'alert' : 'status'}
          className={
            jsonStatus.type === 'error'
              ? 'flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300'
              : 'flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300'
          }
        >
          {jsonStatus.type === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{jsonStatus.text}</span>
        </div>
      )}

      {pendingBackup && (
        <Card className="border-amber-500/35 bg-amber-500/[0.06]">
          <CardContent className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Confirmar restauração de {pendingBackup.fileName}
                </p>
                <p className="text-[var(--text-secondary)]">
                  Validado: {pendingBackup.summary.monthsCount} meses ·{' '}
                  {pendingBackup.summary.goalsCount} metas ·{' '}
                  {pendingBackup.summary.habitsCount} hábitos ·{' '}
                  {pendingBackup.summary.weeklyTasksCount} tarefas semanais.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cancelar prévia"
                onClick={() => setPendingBackup(null)}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => confirmJsonImport('merge')}>
                Mesclar aos dados atuais
              </Button>
              <Button variant="danger" size="sm" onClick={() => confirmJsonImport('replace')}>
                Substituir tudo
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPendingBackup(null)}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Grade limpa 2x2: Exportar JSON · Importar JSON · Importar Planilha · Extratos Bancários */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between p-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
                <Download className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge tone="neutral" className="font-mono">
                .json
              </Badge>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Exportar Backup Completo
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Gera uma cópia portátil com finanças, metas, rotina semanal, histórico e preferências.
              </p>
            </div>
          </div>
          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="primary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={handleExportJson}
              icon={<Download className="h-3.5 w-3.5" />}
            >
              Baixar backup .json
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                <FileJson className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge tone="neutral" className="font-mono">
                .json
              </Badge>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Importar Backup JSON
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Valide o arquivo com prévia segura e escolha entre mesclar ou restaurar seu estado completo.
              </p>
            </div>
          </div>
          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]">
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonFileChange}
              aria-label="Selecionar arquivo de backup JSON"
              className="hidden"
            />
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => jsonInputRef.current?.click()}
              icon={<Upload className="h-3.5 w-3.5" />}
            >
              Selecionar arquivo .json
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/12 text-violet-700 dark:text-violet-300">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge tone="neutral" className="font-mono">
                .xlsx
              </Badge>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Importar Planilha Excel
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Traga lançamentos mensais, entradas e saídas de planilhas existentes sem sobrescrever outros meses.
              </p>
            </div>
          </div>
          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setShowExcelPanel((prev) => !prev)}
              icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            >
              {showExcelPanel ? 'Ocultar importador .xlsx' : 'Abrir importador .xlsx'}
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300">
                <Landmark className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge tone="neutral" className="font-mono">
                .ofx / .csv
              </Badge>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Extratos Bancários
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Importe extratos do Nubank, Sicoob, Itaú, Inter e outros bancos com deduplicação automática.
              </p>
            </div>
          </div>
          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]">
            <Link
              href="/settings/banks"
              className={buttonClasses('outline', 'sm')}
            >
              Ir para Contas Bancárias
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </div>

      {showExcelPanel && <ExcelImporterCard />}

      <LocalToCloudMigrationCard />
    </div>
  );
}
