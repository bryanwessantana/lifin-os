'use client';

import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleAlert,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SafeBankConnectionDto } from '@/app/api/banks/connections/route';
import { Badge } from '@/components/ui/Badge';
import { BankInstitutionLogo, type BankBrandId } from '@/components/ui/BrandLogos';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import {
  SUGGESTED_COST_CENTERS,
  encodeCostCenterNote,
} from '@/lib/costCenters';
import { formatBRL, formatDateBR } from '@/lib/format';
import { getMonthLabel } from '@/lib/months';
import {
  buildPaymentMethodOptions,
  encodeCustomPaymentNote,
  resolvePaymentMethodSelection,
} from '@/lib/paymentMethods';
import {
  markDuplicateBankTransactions,
  ofxBankSyncAdapter,
  type DeduplicatedBankTransaction,
} from '@/lib/providers/banking';

interface BankInstitutionCardMeta {
  id: BankBrandId;
  name: string;
  segment: string;
}

const FEATURED_BANKS: BankInstitutionCardMeta[] = [
  { id: 'nubank', name: 'Nubank', segment: 'PF & PJ · Conta e Cartão' },
  { id: 'sicoob', name: 'Sicoob', segment: 'Cooperativa · PF & CNPJ' },
  { id: 'itau', name: 'Itaú', segment: 'Conta Corrente & Cartões' },
  { id: 'bradesco', name: 'Bradesco', segment: 'PF & Empresas' },
  { id: 'inter', name: 'Banco Inter', segment: 'Conta Digital · PF & PJ' },
  { id: 'bb', name: 'Banco do Brasil', segment: 'PF & Empresarial' },
];

function BankBrandLogo({ bank }: { bank: BankInstitutionCardMeta }) {
  return <BankInstitutionLogo bankId={bank.id} />;
}

const LOCAL_BANK_CONNS_KEY = 'lifin-os:local-bank-connections:v1';

export default function BanksSettingsPage() {
  const {
    isCloudSession,
    financeData,
    selectedMonthKey,
    performancePrefs,
    activeWorkspace,
    addTransaction,
  } = useLifeOs();

  const isBusinessWorkspace = activeWorkspace.type === 'business';
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* -------------------- Estado da Importação OFX / CSV -------------------- */
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRaw, setParsedRaw] = useState<DeduplicatedBankTransaction[]>([]);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [forceSelectedMonth, setForceSelectedMonth] = useState(true);
  const [paymentMethodValue, setPaymentMethodValue] = useState<string>('std:Débito');
  const [costCenter, setCostCenter] = useState('');
  const [importFeedback, setImportFeedback] = useState<{
    importedCount: number;
    monthLabel: string;
  } | null>(null);

  /* -------------------- Estado Open Finance (bank_connections) -------------------- */
  const [connections, setConnections] = useState<SafeBankConnectionDto[]>([]);
  const [loadingConns, setLoadingConns] = useState(false);
  const [busyBankId, setBusyBankId] = useState<string | null>(null);
  const [openFinanceNotice, setOpenFinanceNotice] = useState<string | null>(null);

  const loadConnections = useCallback(async () => {
    if (!isCloudSession) {
      try {
        const raw = window.localStorage.getItem(LOCAL_BANK_CONNS_KEY);
        const parsed = raw ? (JSON.parse(raw) as SafeBankConnectionDto[]) : [];
        if (Array.isArray(parsed)) setConnections(parsed);
      } catch {
        setConnections([]);
      }
      return;
    }

    setLoadingConns(true);
    try {
      const res = await fetch('/api/banks/connections', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const payload = (await res.json().catch(() => null)) as {
        connections?: SafeBankConnectionDto[];
      } | null;
      if (Array.isArray(payload?.connections)) {
        setConnections(payload.connections);
      }
    } finally {
      setLoadingConns(false);
    }
  }, [isCloudSession]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadConnections();
    });
    return () => {
      cancelled = true;
    };
  }, [loadConnections]);

  // Recalcula deduplicação se o usuário alternar "Forçar mês selecionado" ou após importar
  const previewRows = useMemo(() => {
    if (parsedRaw.length === 0) return [];
    return markDuplicateBankTransactions(
      parsedRaw,
      financeData.months,
      forceSelectedMonth ? selectedMonthKey : undefined,
    );
  }, [financeData.months, forceSelectedMonth, parsedRaw, selectedMonthKey]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    setParseWarnings([]);
    setImportFeedback(null);

    try {
      const text = await file.text();
      const result = await ofxBankSyncAdapter.importStatement({
        content: text,
        fileName: file.name,
      });

      if (!result.ok) {
        setParsedRaw([]);
        setSelectedIds(new Set());
        setFileName(file.name);
        setParseError(result.message);
        return;
      }

      const deduped = markDuplicateBankTransactions(
        result.transactions,
        financeData.months,
        forceSelectedMonth ? selectedMonthKey : undefined,
      );

      setFileName(file.name);
      setParsedRaw(deduped);
      setParseWarnings(result.warnings);
      setSelectedIds(
        new Set(deduped.filter((row) => !row.isDuplicate).map((row) => row.externalId)),
      );
    } catch {
      setParseError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const toggleRowSelection = (externalId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(externalId)) {
        next.delete(externalId);
      } else {
        next.add(externalId);
      }
      return next;
    });
  };

  const selectAllNonDuplicates = () => {
    setSelectedIds(
      new Set(previewRows.filter((r) => !r.isDuplicate).map((r) => r.externalId)),
    );
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleImportSelected = () => {
    const toImport = previewRows.filter((row) => selectedIds.has(row.externalId));
    if (toImport.length === 0) return;

    const customMethods = performancePrefs.customPaymentMethods ?? [];
    const resolvedPm = resolvePaymentMethodSelection(paymentMethodValue, customMethods);
    const pmNote = encodeCustomPaymentNote(resolvedPm.customName);
    const combinedNotes = isBusinessWorkspace
      ? encodeCostCenterNote(costCenter, pmNote)
      : pmNote;

    for (const tx of toImport) {
      const effectiveDate = forceSelectedMonth
        ? `${selectedMonthKey}-${tx.date.slice(8, 10)}`
        : tx.date;

      addTransaction({
        kind: tx.direction === 'CREDIT' ? 'INCOME' : 'EXPENSE',
        description: tx.description,
        category: tx.inferredCategory,
        amount: tx.amount,
        paymentMethod: resolvedPm.paymentMethod,
        date: effectiveDate,
        status: 'PAGO',
        isPlanned: false,
        isFixed: false,
        notes: combinedNotes,
      });
    }

    setImportFeedback({
      importedCount: toImport.length,
      monthLabel: getMonthLabel(selectedMonthKey),
    });
    setSelectedIds(new Set());
  };

  const handlePrepareOpenFinance = async (bank: BankInstitutionCardMeta) => {
    setOpenFinanceNotice(null);
    setBusyBankId(bank.id);

    try {
      if (!isCloudSession) {
        const nextItem: SafeBankConnectionDto = {
          id: `bank-local-${bank.id}`,
          institutionCode: bank.id,
          institutionName: bank.name,
          workspaceId: isBusinessWorkspace ? activeWorkspace.id : null,
          syncSource: 'open_finance',
          status: 'pending',
          accountMask: null,
          lastSyncedAt: null,
          createdAt: new Date().toISOString(),
        };
        setConnections((prev) => {
          const filtered = prev.filter((c) => c.institutionCode !== bank.id);
          const next = [...filtered, nextItem];
          try {
            window.localStorage.setItem(LOCAL_BANK_CONNS_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        setOpenFinanceNotice(
          `${bank.name} preparado para Open Finance (Pluggy/Belvo). Assim que o agregador for ativado, a sincronização automática aparecerá aqui.`,
        );
        return;
      }

      const res = await fetch('/api/banks/connections', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionCode: bank.id,
          workspaceId: isBusinessWorkspace ? activeWorkspace.id : undefined,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        notice?: string;
        message?: string;
      } | null;

      if (!res.ok) {
        setOpenFinanceNotice(
          payload?.message || 'Não foi possível registrar a conexão Open Finance agora.',
        );
        return;
      }

      setOpenFinanceNotice(
        payload?.notice ||
          `${bank.name} registrado em bank_connections (status: aguardando ativação do Open Finance Brasil).`,
      );
      await loadConnections();
    } finally {
      setBusyBankId(null);
    }
  };

  const handleRemoveConnection = async (conn: SafeBankConnectionDto) => {
    setBusyBankId(conn.institutionCode);
    try {
      if (!isCloudSession) {
        setConnections((prev) => {
          const next = prev.filter((c) => c.id !== conn.id);
          try {
            window.localStorage.setItem(LOCAL_BANK_CONNS_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }

      const res = await fetch(`/api/banks/connections?id=${encodeURIComponent(conn.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (res.ok) {
        await loadConnections();
      }
    } finally {
      setBusyBankId(null);
    }
  };

  const selectedRows = previewRows.filter((r) => selectedIds.has(r.externalId));
  const duplicateCount = previewRows.filter((r) => r.isDuplicate).length;
  const totalCredits = selectedRows
    .filter((r) => r.direction === 'CREDIT')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalDebits = selectedRows
    .filter((r) => r.direction === 'DEBIT')
    .reduce((sum, r) => sum + r.amount, 0);

  const customMethods = performancePrefs.customPaymentMethods ?? [];
  const allPmOpts = buildPaymentMethodOptions(customMethods);
  const stdPmOpts = allPmOpts.filter((o) => o.value.startsWith('std:'));
  const customPmOpts = allPmOpts.filter((o) => o.value.startsWith('custom:'));

  const connectionByCode = new Map(connections.map((c) => [c.institutionCode, c]));

  return (
    <div className="space-y-6">
      {/* Seção 1: Importar Extrato (OFX / CSV — disponível agora) */}
      <Card>
        <CardHeader
          icon={<FileSpreadsheet />}
          title="Importar Extrato (OFX / CSV)"
          description="Envie extratos bancários do Nubank, Sicoob, Itaú, Inter, Bradesco ou BB. A leitura acontece localmente no seu navegador, sem enviar arquivos para terceiros."
          actions={<Badge tone="emerald">Disponível agora</Badge>}
        />

        <CardContent className="space-y-5">
          {/* Área de Upload */}
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {fileName ? `Arquivo carregado: ${fileName}` : 'Selecione um arquivo .ofx, .qfx ou .csv'}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Processamento 100% local · deduplicação automática por data, valor e descrição
                </p>
              </div>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <input
                ref={fileInputRef}
                type="file"
                accept=".ofx,.qfx,.csv,text/csv,application/x-ofx"
                onChange={(e) => {
                  void handleFileSelected(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Button
                variant="primary"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="h-3.5 w-3.5" />}
              >
                {fileName ? 'Trocar arquivo' : 'Escolher extrato'}
              </Button>
              {fileName && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Limpar arquivo carregado"
                  onClick={() => {
                    setFileName(null);
                    setParsedRaw([]);
                    setSelectedIds(new Set());
                    setParseError(null);
                    setParseWarnings([]);
                    setImportFeedback(null);
                  }}
                  icon={<X className="h-4 w-4" />}
                />
              )}
            </div>
          </div>

          {/* Opções de importação */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="bank-import-pm"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Forma de pagamento padrão
              </label>
              <Select
                id="bank-import-pm"
                selectSize="sm"
                value={paymentMethodValue}
                onChange={(e) => setPaymentMethodValue(e.target.value)}
              >
                {customPmOpts.length > 0 ? (
                  <>
                    <optgroup label="Padrão">
                      {stdPmOpts.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Personalizadas">
                      {customPmOpts.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  </>
                ) : (
                  stdPmOpts.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                )}
              </Select>
            </div>

            {isBusinessWorkspace && (
              <div>
                <label
                  htmlFor="bank-import-cc"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Projeto / Centro de Custo (opcional)
                </label>
                <Input
                  id="bank-import-cc"
                  inputSize="sm"
                  type="text"
                  list="bank-import-cc-list"
                  maxLength={60}
                  value={costCenter}
                  onChange={(e) => setCostCenter(e.target.value)}
                  placeholder="Ex.: Operacional, Projeto Cliente…"
                />
                <datalist id="bank-import-cc-list">
                  {SUGGESTED_COST_CENTERS.map((cc) => (
                    <option key={cc} value={cc} />
                  ))}
                </datalist>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2.5 sm:col-span-2 lg:col-span-1">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  Importar em {getMonthLabel(selectedMonthKey)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {forceSelectedMonth
                    ? 'Aloca todas as linhas no mês selecionado'
                    : 'Mantém o mês original de cada data do extrato'}
                </p>
              </div>
              <Switch
                checked={forceSelectedMonth}
                onCheckedChange={setForceSelectedMonth}
                label="Importar no mês selecionado"
              />
            </div>
          </div>

          {parseError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
            >
              <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {importFeedback && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3.5 text-xs text-emerald-800 dark:text-emerald-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {importFeedback.importedCount}{' '}
                {importFeedback.importedCount === 1
                  ? 'lançamento importado com sucesso'
                  : 'lançamentos importados com sucesso'}{' '}
                {forceSelectedMonth ? `em ${importFeedback.monthLabel}` : 'nos respectivos meses'}.
              </span>
              <Link href="/finances" className={buttonClasses('secondary', 'sm')}>
                Ver em Financeiro
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Prévia das Transações Detectadas */}
          {previewRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="neutral">{previewRows.length} detectadas</Badge>
                  <Badge tone="cyan">{selectedRows.length} selecionadas</Badge>
                  {duplicateCount > 0 && (
                    <Badge tone="amber">{duplicateCount} duplicadas</Badge>
                  )}
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    +{formatBRL(totalCredits)}
                  </span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    −{formatBRL(totalDebits)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={selectAllNonDuplicates}>
                    Selecionar novas
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearSelection}>
                    Desmarcar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={selectedRows.length === 0}
                    onClick={handleImportSelected}
                    icon={<Check className="h-3.5 w-3.5" />}
                  >
                    Importar selecionadas ({selectedRows.length})
                  </Button>
                </div>
              </div>

              {parseWarnings.length > 0 && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  {parseWarnings.length}{' '}
                  {parseWarnings.length === 1
                    ? 'linha ignorada durante a leitura do arquivo.'
                    : 'linhas ignoradas durante a leitura do arquivo.'}
                </p>
              )}

              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                <Table className="min-w-[680px]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-10">Sel.</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Categoria sugerida</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewRows.map((row) => {
                      const checked = selectedIds.has(row.externalId);
                      const isCredit = row.direction === 'CREDIT';
                      return (
                        <TableRow
                          key={row.externalId}
                          className={cn(row.isDuplicate && !checked && 'opacity-60')}
                        >
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRowSelection(row.externalId)}
                              aria-label={`Selecionar ${row.description}`}
                              className="h-4 w-4 cursor-pointer rounded border-[var(--border-strong)] accent-cyan-600"
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-[var(--text-muted)]">
                            {formatDateBR(row.date)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-md',
                                  isCredit
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                                )}
                              >
                                {isCredit ? (
                                  <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </span>
                              <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                                {row.description}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-[var(--text-secondary)]">
                            {row.inferredCategory}
                          </TableCell>
                          <TableCell>
                            {row.isDuplicate ? (
                              <Badge tone="amber">Duplicada</Badge>
                            ) : (
                              <Badge tone="emerald">Nova</Badge>
                            )}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'whitespace-nowrap text-right font-mono text-sm font-semibold tabular-nums',
                              isCredit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--text-primary)]',
                            )}
                          >
                            {isCredit ? '+' : '−'} {formatBRL(row.amount)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Seção 2: Conexão Automática (Open Finance Brasil — em breve) */}
      <Card>
        <CardHeader
          icon={<Landmark />}
          title="Conexão Automática (Open Finance Brasil)"
          description="Sincronização automática de saldos e extratos via agregador homologado (Pluggy / Belvo) usando o adaptador BankSyncProvider."
          actions={<Badge tone="violet">Em breve</Badge>}
        />
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-violet-500/20 bg-violet-500/8 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-[var(--text-secondary)]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              <p className="leading-relaxed">
                Arquitetura pronta para <strong className="text-[var(--text-primary)]">Pluggy / Belvo</strong>{' '}
                com consentimento regulado pelo Banco Central e tokens cifrados em{' '}
                <code className="font-mono text-[11px]">AES-256-GCM</code> na tabela{' '}
                <code className="font-mono text-[11px]">bank_connections</code>.
              </p>
            </div>
            {loadingConns && (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--text-muted)]" />
            )}
          </div>

          {openFinanceNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-900 dark:text-cyan-200"
            >
              <span>{openFinanceNotice}</span>
              <button
                type="button"
                onClick={() => setOpenFinanceNotice(null)}
                aria-label="Fechar aviso"
                className="shrink-0 rounded p-0.5 hover:bg-cyan-500/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURED_BANKS.map((bank) => {
              const existing = connectionByCode.get(bank.id);
              const isBusy = busyBankId === bank.id;
              return (
                <div
                  key={bank.id}
                  className="flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <BankBrandLogo bank={bank} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {bank.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {bank.segment}
                        </p>
                      </div>
                    </div>
                    <Badge
                      tone={existing ? 'cyan' : 'neutral'}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {existing ? 'Preparado' : 'Em breve'}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    {existing ? (
                      <>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Aguardando Open Finance
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isBusy}
                          onClick={() => void handleRemoveConnection(existing)}
                          aria-label={`Remover preparação de ${bank.name}`}
                          className="text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                          icon={
                            isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )
                          }
                        />
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={isBusy}
                        onClick={() => void handlePrepareOpenFinance(bank)}
                        icon={
                          isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {isBusy ? 'Preparando…' : 'Preparar conexão'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
