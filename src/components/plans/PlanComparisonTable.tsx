'use client';

import { Check, Layers, Minus, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { cn } from '@/lib/cn';
import {
  PLAN_ORDER,
  PLANS,
  type FeatureId,
  type PlanTier,
} from '@/lib/plans';

/**
 * Lista detalhada do que cada plano Pessoal (CPF) inclui — usada tanto na
 * landing page (`/`) quanto em `/planos`.
 */
export const PERSONAL_PLAN_HIGHLIGHTS: Record<Exclude<PlanTier, 'custom'>, string[]> = {
  routine: [
    'Tarefas semanais com rollover automático',
    'Hábitos diários Seg–Dom com histórico semanal',
    'Grade horária com arrastar, redimensionar e notas',
    'Fichas de treinos e planos de estudo',
    'Metas de performance com roadmap visual',
    'Índice combinado e evolução de consistência (Q1–Q4)',
  ],
  finance: [
    'Entradas, saídas, contas fixas e variáveis por mês',
    'Categorias e formas de pagamento customizadas',
    'Importação de planilhas .xlsx e extratos .ofx / .csv',
    'Reservas e metas com rendimento CDB / Caixinha',
    'Planejamento de meses futuros e templates prontos',
    'Alertas de vencimento e comparativo mês a mês',
  ],
  full: [
    'Tudo de Rotina & Performance + Apenas Finanças',
    'Visão Geral executiva unificada (caixa + rotina)',
    'Painel de insights cruzados e projeção de metas',
    'Busca global (⌘K) e captura rápida por voz',
    'Backup completo em JSON e sincronização na nuvem',
  ],
};

interface ComparisonRow {
  id: string;
  label: string;
  feature: FeatureId;
  isAddon?: boolean;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    id: 'fin-core',
    label: 'Entradas, saídas, contas fixas e comparativo mensal',
    feature: 'finance',
  },
  {
    id: 'fin-import',
    label: 'Categorias/pagamentos customizados e importação .xlsx / .ofx / .csv',
    feature: 'finance',
  },
  {
    id: 'fin-goals',
    label: 'Reservas & Metas com projeção de rendimento CDB / Caixinha',
    feature: 'goals',
  },
  {
    id: 'fin-planning',
    label: 'Planejamento de meses futuros e templates recorrentes',
    feature: 'monthPlanning',
  },
  {
    id: 'rot-tasks',
    label: 'Tarefas semanais com rollover e hábitos diários Seg–Dom',
    feature: 'routine',
  },
  {
    id: 'rot-schedule',
    label: 'Grade horária semanal com drag, resize e notas',
    feature: 'routine',
  },
  {
    id: 'perf-plans',
    label: 'Treinos, estudos, metas e roadmap visual de entregas',
    feature: 'performance',
  },
  {
    id: 'perf-index',
    label: 'Índice combinado ponderado e evolução Q1–Q4',
    feature: 'performance',
  },
  {
    id: 'ai-multimodal',
    label: 'Assistente IA multimodal (comprovantes, microfone e prévia)',
    feature: 'aiAssistant',
    isAddon: true,
  },
];

interface PlanComparisonTableProps {
  /** Plano atualmente selecionado em `/planos` (opcional na landing page). */
  selectedTier?: PlanTier;
  /** Módulos marcados no modo Personalizado (quando em `/planos`). */
  customFeatures?: FeatureId[];
  /** Estado do Add-on IA no modo Personalizado. */
  includeAiAddon?: boolean;
}

export function PlanComparisonTable({
  selectedTier,
  customFeatures,
  includeAiAddon,
}: PlanComparisonTableProps) {
  const isInteractiveCustom = Array.isArray(customFeatures);

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-[var(--bg-surface)] shadow-[var(--shadow-card)] dark:border-[var(--border-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4 sm:px-7 sm:py-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
              Comparação entre planos
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Veja exatamente o que cada plano pessoal libera — todos incluem 14 dias grátis.
            </p>
          </div>
        </div>
        <Badge tone="violet">
          <Sparkles /> IA disponível como add-on em qualquer plano
        </Badge>
      </div>

      <div className="overflow-x-auto">
        <Table className="min-w-[660px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[42%] pl-5 sm:pl-7">Recurso / Módulo</TableHead>
              {PLAN_ORDER.map((id) => {
                const isHighlighted = selectedTier ? selectedTier === id : id === 'full';
                return (
                  <TableHead
                    key={id}
                    className={cn(
                      'text-center',
                      isHighlighted &&
                        'bg-cyan-500/[0.06] font-semibold text-[var(--text-primary)]',
                    )}
                  >
                    <div className="flex flex-col items-center gap-1 py-0.5">
                      <span>{PLANS[id].name}</span>
                      {selectedTier === id ? (
                        <Badge tone="cyan">Selecionado</Badge>
                      ) : !selectedTier && id === 'full' ? (
                        <Badge tone="cyan">Popular</Badge>
                      ) : null}
                    </div>
                  </TableHead>
                );
              })}
              <TableHead
                className={cn(
                  'pr-5 text-center sm:pr-7',
                  selectedTier === 'custom' &&
                    'bg-cyan-500/[0.06] font-semibold text-[var(--text-primary)]',
                )}
              >
                <div className="flex flex-col items-center gap-1 py-0.5">
                  <span>Personalizado</span>
                  {selectedTier === 'custom' && <Badge tone="cyan">Selecionado</Badge>}
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {COMPARISON_ROWS.map((row) => {
              const customIncluded = isInteractiveCustom
                ? row.isAddon
                  ? Boolean(includeAiAddon)
                  : customFeatures.includes(row.feature)
                : null;

              return (
                <TableRow key={row.id}>
                  <TableCell className="pl-5 text-xs font-medium text-[var(--text-primary)] sm:pl-7 sm:text-sm">
                    <span>{row.label}</span>
                    {row.isAddon && (
                      <Badge tone="violet" className="ml-2 align-middle">
                        Add-on
                      </Badge>
                    )}
                  </TableCell>

                  {PLAN_ORDER.map((id) => {
                    const included = row.isAddon
                      ? true
                      : PLANS[id].features.includes(row.feature);
                    const isHighlighted = selectedTier ? selectedTier === id : id === 'full';
                    return (
                      <TableCell
                        key={`${row.id}-${id}`}
                        className={cn(
                          'text-center',
                          isHighlighted && 'bg-cyan-500/[0.04]',
                        )}
                      >
                        {included ? (
                          <span
                            className={cn(
                              'inline-flex h-6 w-6 items-center justify-center rounded-full',
                              row.isAddon
                                ? 'bg-violet-500/12 text-violet-600 dark:text-violet-300'
                                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
                            )}
                            title={row.isAddon ? 'Disponível como add-on' : 'Incluído'}
                          >
                            <Check
                              className="h-3.5 w-3.5"
                              aria-label={row.isAddon ? 'Disponível como add-on' : 'Incluído'}
                            />
                          </span>
                        ) : (
                          <Minus
                            className="mx-auto h-4 w-4 text-[var(--text-muted)]/45"
                            aria-label="Não incluído"
                          />
                        )}
                      </TableCell>
                    );
                  })}

                  <TableCell
                    className={cn(
                      'pr-5 text-center sm:pr-7',
                      selectedTier === 'custom' && 'bg-cyan-500/[0.04]',
                    )}
                  >
                    {customIncluded === null ? (
                      <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        Sob escolha
                      </span>
                    ) : customIncluded ? (
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full',
                          row.isAddon
                            ? 'bg-violet-500/12 text-violet-600 dark:text-violet-300'
                            : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
                        )}
                      >
                        <Check className="h-3.5 w-3.5" aria-label="Incluído no personalizado" />
                      </span>
                    ) : (
                      <Minus
                        className="mx-auto h-4 w-4 text-[var(--text-muted)]/45"
                        aria-label="Não incluído no personalizado"
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
