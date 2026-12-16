'use client';

import {
  ArrowRight,
  Bot,
  Check,
  CheckCheck,
  CircleAlert,
  Loader2,
  RefreshCw,
  SendHorizontal,
  Server,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  ACTION_TYPE_LABELS,
  previewAction,
  type ActionContext,
  type AssistantState,
  type ProposedAction,
} from '@/lib/assistantActions';
import {
  createRemoteAssistantEngine,
  localAssistantEngine,
  suggestLocally,
  type AssistantEngine,
  type AssistantInput,
  type SuggestionResult,
} from '@/lib/assistantEngine';
import { cn } from '@/lib/cn';
import { getMonthLabel } from '@/lib/months';
import { FEATURE_LABELS, type FeatureId } from '@/lib/plans';

const remoteEngine = createRemoteAssistantEngine('/api/assistant/suggest');
const ENGINES: AssistantEngine[] = [localAssistantEngine, remoteEngine];

const PROMPT_EXAMPLES: Array<{ text: string; feature: FeatureId }> = [
  { text: 'planejar o próximo mês', feature: 'monthPlanning' },
  { text: 'gastei 42 uber', feature: 'finance' },
  { text: 'aporte 300 reserva', feature: 'goals' },
  { text: 'tarefa revisar currículo alta', feature: 'routine' },
  { text: 'hábito meditar 5x', feature: 'routine' },
];

const IMPACT_TONE: Record<NonNullable<ProposedAction['impact']>, BadgeTone> = {
  alto: 'rose',
  medio: 'amber',
  baixo: 'neutral',
};

interface HistoryEntry {
  undoId: string;
  label: string;
  proposals: ProposedAction[];
  status: 'applied' | 'undone';
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function AssistantDrawer() {
  const { isAssistantOpen } = useLifeOs();
  // Montado só quando aberto: sugestões calculadas na abertura, sem efeitos no 1º render
  return isAssistantOpen ? <AssistantPanel /> : null;
}

function AssistantPanel() {
  const {
    setAssistantOpen,
    entitlements,
    financeData,
    routineData,
    selectedMonthKey,
    performancePrefs,
    monthTemplates,
    applyAssistantProposals,
    undoEntry,
    lastUndoId,
  } = useLifeOs();

  const close = () => setAssistantOpen(false);
  const canUse = entitlements.can('aiAssistant');
  const panelRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const buildInput = (): AssistantInput => ({
    finance: financeData,
    routine: routineData,
    selectedMonthKey,
    monthlySavingsTarget: performancePrefs.monthlySavingsTarget,
    today: todayIso(),
    can: entitlements.can,
    monthTemplates,
  });

  const [engineId, setEngineId] = useState<string>('local');
  const [prompt, setPrompt] = useState('');
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResult | null>(() =>
    canUse ? suggestLocally(buildInput()) : null,
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(result?.proposals.map((p) => p.id) ?? []),
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    promptRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAssistantOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setAssistantOpen]);

  const state: AssistantState = { finance: financeData, routine: routineData };
  const ctx: ActionContext = { monthTemplates };
  const proposals = useMemo(() => result?.proposals ?? [], [result]);
  // A prévia é recalculada com o estado atual: aplicar uma sugestão pode invalidar outra
  const previews = useMemo(
    () => new Map(proposals.map((p) => [p.id, previewAction(p.action, state, ctx)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [proposals, financeData, routineData, monthTemplates],
  );
  const applicable = proposals.filter((p) => !previews.get(p.id)?.error);
  const selectedApplicable = applicable.filter((p) => selected.has(p.id));

  const run = async (text?: string) => {
    setError(null);
    setFlash(null);
    setLoading(true);
    const engine = ENGINES.find((e) => e.id === engineId) ?? localAssistantEngine;
    try {
      const res = await engine.suggest(buildInput(), text);
      setResult(res);
      setSelected(new Set(res.proposals.map((p) => p.id)));
    } catch (err) {
      // Provedor indisponível: mantém o app útil com o motor local
      const fallback = await localAssistantEngine.suggest(buildInput(), text);
      setResult(fallback);
      setSelected(new Set(fallback.proposals.map((p) => p.id)));
      setError(
        `${engine.label}: ${err instanceof Error ? err.message : 'falha desconhecida'}. Mostrando sugestões do motor local.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const apply = (items: ProposedAction[]) => {
    if (items.length === 0) return;
    const res = applyAssistantProposals(items);
    const appliedIds = new Set(res.results.filter((r) => r.ok).map((r) => r.id));
    const failed = res.results.filter((r) => !r.ok);
    if (res.undoId) {
      const applied = items.filter((p) => appliedIds.has(p.id));
      setHistory((prev) => [
        { undoId: res.undoId!, label: applied.length === 1 ? applied[0].title : `${applied.length} sugestões`, proposals: applied, status: 'applied' },
        ...prev,
      ]);
    }
    setResult((prev) => (prev ? { ...prev, proposals: prev.proposals.filter((p) => !appliedIds.has(p.id)) } : prev));
    setSelected((prev) => new Set([...prev].filter((id) => !appliedIds.has(id))));
    setFlash(
      failed.length > 0
        ? `${res.appliedCount} aplicada(s); ${failed.length} ignorada(s): ${failed[0].error}`
        : `${res.appliedCount} ${res.appliedCount === 1 ? 'alteração aplicada' : 'alterações aplicadas'}.`,
    );
  };

  const undoHistory = (entry: HistoryEntry) => {
    if (!undoEntry(entry.undoId)) {
      setFlash('Há ações mais recentes por cima desta. Desfaça-as primeiro (⌘Z).');
      return;
    }
    setHistory((prev) => prev.map((h) => (h.undoId === entry.undoId ? { ...h, status: 'undone' } : h)));
    // As sugestões desfeitas voltam para a lista, prontas para reaplicar
    setResult((prev) => (prev ? { ...prev, proposals: [...entry.proposals, ...prev.proposals] } : prev));
    setFlash(`Desfeito: ${entry.label}.`);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const lockedByFeature = useMemo(() => {
    const map = new Map<FeatureId, number>();
    for (const l of result?.locked ?? []) map.set(l.feature, (map.get(l.feature) ?? 0) + 1);
    return [...map.entries()];
  }, [result]);

  const latestApplied = history.find((h) => h.status === 'applied');

  return (
    <div className="fixed inset-0 z-[65] flex justify-end" role="presentation">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] animate-fade-in" onClick={close} aria-hidden="true" />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Assistente / Planejador IA"
        className="relative z-10 flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in sm:max-w-lg xl:max-w-xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-start gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">Assistente / Planejador IA</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Sugere mudanças com prévia. Nada é alterado sem você confirmar, e tudo pode ser desfeito.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar assistente"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!canUse ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <UpgradeNotice feature="aiAssistant" />
          </div>
        ) : (
          <>
            {/* Pedido */}
            <form
              className="space-y-2.5 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.trim()) void run(prompt);
              }}
            >
              <label htmlFor="assistant-prompt" className="sr-only">
                Pedido para o assistente
              </label>
              <div className="flex items-end gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 focus-within:border-violet-500/60">
                <textarea
                  id="assistant-prompt"
                  ref={promptRef}
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (prompt.trim()) void run(prompt);
                    }
                  }}
                  placeholder='Ex.: "planejar janeiro", "gastei 42 uber; hábito meditar 5x"'
                  className="min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="icon-sm"
                  disabled={!prompt.trim() || isLoading}
                  aria-label="Pedir sugestões"
                  icon={isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {PROMPT_EXAMPLES.filter((ex) => entitlements.can(ex.feature)).map((ex) => (
                  <button
                    key={ex.text}
                    type="button"
                    onClick={() => {
                      setPrompt(ex.text);
                      void run(ex.text);
                    }}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-violet-500/40 hover:text-violet-700 dark:hover:text-violet-300"
                  >
                    {ex.text}
                  </button>
                ))}
                <Button
                  variant="ghost"
                  size="xs"
                  className="ml-auto"
                  onClick={() => {
                    setPrompt('');
                    void run();
                  }}
                  icon={<RefreshCw className="h-3 w-3" />}
                >
                  Sugestões de {getMonthLabel(selectedMonthKey)}
                </Button>
              </div>
            </form>

            {/* Lista */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
              {flash && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{flash}</span>
                  {latestApplied && latestApplied.undoId === lastUndoId && (
                    <Button variant="outline" size="xs" onClick={() => undoHistory(latestApplied)} icon={<Undo2 className="h-3 w-3" />}>
                      Desfazer
                    </Button>
                  )}
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {error}
                </div>
              )}
              {result?.notes.map((note) => (
                <p key={note} className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  {note}
                </p>
              ))}

              {proposals.map((p) => {
                const preview = previews.get(p.id);
                const invalid = !!preview?.error;
                const checked = selected.has(p.id) && !invalid;
                return (
                  <article
                    key={p.id}
                    className={cn(
                      'rounded-2xl border bg-[var(--bg-surface)] p-3.5 shadow-xs transition-colors',
                      checked ? 'border-violet-500/45' : 'border-[var(--border-subtle)]',
                      invalid && 'opacity-60',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={invalid}
                        onChange={() => toggle(p.id)}
                        aria-label={`Selecionar: ${p.title}`}
                        className="mt-1 h-4 w-4 shrink-0 accent-violet-600"
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="violet">{ACTION_TYPE_LABELS[p.action.type]}</Badge>
                          {p.impact && <Badge tone={IMPACT_TONE[p.impact]}>Impacto {p.impact === 'medio' ? 'médio' : p.impact}</Badge>}
                          {p.source === 'remote' && (
                            <Badge tone="cyan">
                              <Server /> Provedor
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold leading-snug text-[var(--text-primary)]">{p.title}</h3>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{p.rationale}</p>

                        {preview && (
                          <div className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
                            <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                              {preview.verb}: <span className="font-normal text-[var(--text-secondary)]">{preview.summary}</span>
                            </p>
                            {preview.changes.length > 0 && (
                              <dl className="mt-1.5 space-y-1">
                                {preview.changes.map((c) => (
                                  <div key={c.label} className="flex flex-wrap items-center gap-x-1.5 text-[11px] tabular-nums">
                                    <dt className="text-[var(--text-muted)]">{c.label}:</dt>
                                    <dd className="flex flex-wrap items-center gap-1.5 text-[var(--text-primary)]">
                                      {c.before !== undefined && (
                                        <>
                                          <span className="text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/50">{c.before}</span>
                                          <ArrowRight className="h-3 w-3 text-violet-500" aria-label="para" />
                                        </>
                                      )}
                                      <span className="font-medium">{c.after}</span>
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                            {preview.error && (
                              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
                                <CircleAlert className="h-3 w-3" aria-hidden="true" /> {preview.error}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="secondary"
                        size="xs"
                        disabled={invalid}
                        onClick={() => apply([p])}
                        icon={<Check className="h-3 w-3" />}
                      >
                        Aplicar
                      </Button>
                    </div>
                  </article>
                );
              })}

              {result && proposals.length === 0 && result.notes.length === 0 && !flash && (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <Bot className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="text-sm text-[var(--text-secondary)]">Nenhuma sugestão pendente.</p>
                </div>
              )}

              {lockedByFeature.map(([feature, count]) => (
                <div key={feature} className="space-y-1.5">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {count} {count === 1 ? 'sugestão exige' : 'sugestões exigem'} {FEATURE_LABELS[feature]}:
                  </p>
                  <UpgradeNotice feature={feature} compact />
                </div>
              ))}

              {history.length > 0 && (
                <section className="space-y-1.5 pt-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Aplicadas nesta sessão</h3>
                  <ul className="space-y-1">
                    {history.map((h) => (
                      <li key={h.undoId} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]">
                        {h.status === 'applied' ? (
                          <CheckCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Undo2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        )}
                        <span className={cn('min-w-0 flex-1 truncate', h.status === 'undone' && 'line-through')}>{h.label}</span>
                        {h.status === 'applied' && (
                          <Button variant="ghost" size="xs" onClick={() => undoHistory(h)} disabled={h.undoId !== lastUndoId} title={h.undoId !== lastUndoId ? 'Há ações mais recentes por cima desta' : 'Desfazer'}>
                            Desfazer
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {/* Rodapé */}
            <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
              <label className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                Motor
                <select
                  value={engineId}
                  onChange={(e) => setEngineId(e.target.value)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-[11px] text-[var(--text-primary)]"
                >
                  {ENGINES.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="hidden items-center gap-1 text-[11px] text-[var(--text-muted)] lg:flex">
                <Kbd>⌘I</Kbd> abre/fecha
              </span>
              <div className="flex gap-2 sm:ml-auto">
                {applicable.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setSelected(selectedApplicable.length === applicable.length ? new Set() : new Set(applicable.map((p) => p.id)))
                    }
                  >
                    {selectedApplicable.length === applicable.length ? 'Limpar' : 'Selecionar todas'}
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 sm:flex-none"
                  disabled={selectedApplicable.length === 0}
                  onClick={() => apply(selectedApplicable)}
                  icon={<CheckCheck className="h-4 w-4" />}
                >
                  Aplicar selecionadas ({selectedApplicable.length})
                </Button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
