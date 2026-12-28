'use client';

import { useRef, useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import type { ExcelImportResult } from '@/lib/excelImporter';
import { parseFinanceWorkbookWithWorker } from '@/lib/excelWorkerClient';
import { formatDateBR } from '@/lib/format';

export function ExcelImporterCard() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    lastImportSummary,
    lastBackupInfo,
    importExcelResult,
    loadExampleData,
    restoreLastBackup,
    clearLocalData,
  } = useLifeOs();

  const [previewResult, setPreviewResult] = useState<ExcelImportResult | null>(
    null,
  );
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    setErrorMsg(null);
    setPreviewResult(null);

    try {
      const parsed = await parseFinanceWorkbookWithWorker(file);

      if (
        parsed.summary.monthsFound.length === 0 &&
        parsed.summary.routineHabitsCount === 0 &&
        parsed.summary.routineTasksCount === 0
      ) {
        setErrorMsg(
          'Nenhuma aba mensal (Jan–Dez) ou aba Routine reconhecida neste arquivo.',
        );
      } else {
        setPreviewResult(parsed);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler o arquivo .xlsx. Verifique se o formato está válido.',
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = () => {
    if (!previewResult) return;
    importExcelResult(previewResult, importMode);
    setPreviewResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Importar Planilha (.xlsx)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Importe abas mensais (Jan–Dez), Entradas, Gastos, Contas Fixas, Reservas e Routine de{' '}
            <code className="font-mono text-cyan-600 dark:text-cyan-400">
              Finanças - Bryan.xlsx
            </code>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <label className="flex min-h-[40px] w-full cursor-pointer items-center justify-center rounded-xl bg-cyan-600 px-3.5 py-2 text-center text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 sm:min-h-0 sm:w-auto">
            {isParsing ? 'Lendo arquivo...' : 'Selecionar .xlsx'}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={loadExampleData}
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:min-h-0 sm:w-auto"
          >
            Carregar dados de exemplo
          </button>

          {lastBackupInfo && (
            <button
              type="button"
              onClick={restoreLastBackup}
              title={`Backup criado em ${formatDateBR(lastBackupInfo.createdAt.slice(0, 10))} (${lastBackupInfo.reason})`}
              className="min-h-[40px] w-full rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-center text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300 sm:min-h-0 sm:w-auto"
            >
              Restaurar backup anterior
            </button>
          )}

          <button
            type="button"
            onClick={clearLocalData}
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-center text-xs text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 sm:min-h-0 sm:w-auto"
          >
            Limpar dados locais
          </button>
        </div>
      </div>

      {lastImportSummary && !previewResult && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          Última importação:{' '}
          <strong className="font-semibold">{lastImportSummary.fileName}</strong>{' '}
          ({formatDateBR(lastImportSummary.importedAt.slice(0, 10))}) ·{' '}
          {lastImportSummary.monthsFound.length} mês(es),{' '}
          {lastImportSummary.incomesCount} entradas,{' '}
          {lastImportSummary.expensesCount} saídas,{' '}
          {lastImportSummary.goalsCount} metas.
        </div>
      )}

      {errorMsg && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </p>
      )}

      {/* Prévia da Importação */}
      {previewResult && (
        <div className="rounded-xl border border-cyan-500/40 bg-[var(--bg-elevated)] p-4 space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                Prévia da Leitura
              </span>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {previewResult.summary.fileName}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    importMode === 'merge'
                      ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Mesclar (Seguro)
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    importMode === 'replace'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Substituir tudo
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPreviewResult(null)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500"
              >
                Confirmar Importação
              </button>
            </div>
          </div>

          {importMode === 'replace' && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              Atenção: &quot;Substituir tudo&quot; substituirá seus lançamentos e metas atuais pelos da planilha. Um backup automático será criado antes da substituição.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
            <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                Meses
              </span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {previewResult.summary.monthsFound.length}
              </span>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                Entradas
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {previewResult.summary.incomesCount}
              </span>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                Saídas / Fixas
              </span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {previewResult.summary.expensesCount} ({previewResult.summary.fixedBillsCount} fixas)
              </span>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                Metas
              </span>
              <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
                {previewResult.summary.goalsCount} ({previewResult.summary.goalMovementsCount} movs)
              </span>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                Rotina
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                {previewResult.summary.routineHabitsCount} hábitos · {previewResult.summary.routineTasksCount} tasks
              </span>
            </div>
          </div>

          {previewResult.summary.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
              <strong className="block font-semibold">Avisos da leitura:</strong>
              {previewResult.summary.warnings.slice(0, 4).map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
