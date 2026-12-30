'use client';

import {
  ArrowRight,
  Database,
  FileSpreadsheet,
  Landmark,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import type { ExcelImportResult } from '@/lib/excelImporter';
import { parseFinanceWorkbookWithWorker } from '@/lib/excelWorkerClient';
import { formatDateBR } from '@/lib/format';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';

interface ImportDataModalProps {
  open: boolean;
  onClose: () => void;
}

export function ImportDataModal({ open, onClose }: ImportDataModalProps) {
  const { shouldRender, isVisible } = useAnimatedPresence(open, 190);
  if (!shouldRender || typeof document === 'undefined') return null;
  return createPortal(
    <ImportDataDialog isVisible={isVisible} onClose={onClose} />,
    document.body,
  );
}

function ImportDataDialog({
  isVisible,
  onClose,
}: {
  isVisible: boolean;
  onClose: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    lastImportSummary,
    lastBackupInfo,
    importExcelResult,
    loadExampleData,
    restoreLastBackup,
    clearLocalData,
  } = useLifeOs();

  const [previewResult, setPreviewResult] = useState<ExcelImportResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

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
          'Nenhuma aba mensal (Jan–Dez) ou aba de rotina reconhecida neste arquivo.',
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
    onClose();
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4',
        !isVisible && 'pointer-events-none',
      )}
    >
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importar dados financeiros"
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl',
          'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.97] opacity-0',
        )}
      >
        {/* Cabeçalho fixo */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Importar Planilha &amp; Dados
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Importe abas mensais, entradas, saídas, contas fixas, metas e rotina de um arquivo{' '}
                <code className="font-mono text-cyan-600 dark:text-cyan-400">.xlsx</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de importação"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Ação principal: upload .xlsx */}
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/55 px-5 py-6 text-center transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {isParsing ? 'Lendo planilha…' : 'Selecionar arquivo .xlsx'}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Processado localmente no seu navegador antes de salvar.
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {lastImportSummary && !previewResult && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              Última importação:{' '}
              <strong className="font-semibold">{lastImportSummary.fileName}</strong> (
              {formatDateBR(lastImportSummary.importedAt.slice(0, 10))}) ·{' '}
              {lastImportSummary.monthsFound.length} mês(es),{' '}
              {lastImportSummary.incomesCount} entradas, {lastImportSummary.expensesCount} saídas,{' '}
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
            <div className="space-y-3 rounded-2xl border border-cyan-500/40 bg-[var(--bg-elevated)] p-4 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    Prévia da Leitura
                  </span>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {previewResult.summary.fileName}
                  </h3>
                </div>
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium',
                      importMode === 'merge'
                        ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                        : 'text-[var(--text-secondary)]',
                    )}
                  >
                    Mesclar (Seguro)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium',
                      importMode === 'replace'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-[var(--text-secondary)]',
                    )}
                  >
                    Substituir tudo
                  </button>
                </div>
              </div>

              {importMode === 'replace' && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  Atenção: &quot;Substituir tudo&quot; substituirá seus lançamentos e metas atuais
                  pelos da planilha. Um backup automático será criado antes.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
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
                    Saídas
                  </span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {previewResult.summary.expensesCount}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
                  <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                    Metas
                  </span>
                  <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
                    {previewResult.summary.goalsCount}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--bg-surface)] p-2.5">
                  <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                    Rotina
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {previewResult.summary.routineHabitsCount + previewResult.summary.routineTasksCount}
                  </span>
                </div>
              </div>

              {previewResult.summary.warnings.length > 0 && (
                <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong className="block font-semibold">Avisos da leitura:</strong>
                  {previewResult.summary.warnings.slice(0, 4).map((w, idx) => (
                    <p key={idx}>• {w}</p>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="outline" size="xs" onClick={() => setPreviewResult(null)}>
                  Cancelar prévia
                </Button>
                <Button variant="success" size="xs" onClick={handleConfirmImport}>
                  Confirmar Importação
                </Button>
              </div>
            </div>
          )}

          {/* Atalho discreto para extratos bancários .ofx / .csv */}
          <Link
            href="/settings/banks"
            onClick={onClose}
            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-3.5 py-3 text-xs transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <span className="flex items-center gap-2.5">
              <Landmark className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>
                <strong className="block font-semibold text-[var(--text-primary)]">
                  Importar extrato bancário (.ofx / .csv)
                </strong>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Nubank, Sicoob, Itaú, Inter e outros com deduplicação automática
                </span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          </Link>

          {/* Ações secundárias de dados locais */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Outras ações de dados
            </span>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  loadExampleData();
                  onClose();
                }}
                icon={<Database className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Carregar dados de exemplo
              </Button>

              {lastBackupInfo && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    restoreLastBackup();
                    onClose();
                  }}
                  title={`Backup criado em ${formatDateBR(lastBackupInfo.createdAt.slice(0, 10))} (${lastBackupInfo.reason})`}
                  icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Restaurar backup anterior
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearLocalData();
                  onClose();
                }}
                className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Limpar dados locais
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
