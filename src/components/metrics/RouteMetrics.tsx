'use client';

import {
  Activity,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Clock,
  Database,
  Flame,
  Gauge,
  Hourglass,
  Layers,
  PiggyBank,
  PlugZap,
  Receipt,
  Rocket,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo } from 'react';
import { MetricsPanel, StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateConsolidatedFinancialGoals,
  calculatePeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { formatBRL, formatDateTimeBR, formatNumberBR, formatPercent } from '@/lib/format';
import {
  calculateFinanceRouteMetrics,
  calculatePerformanceRouteMetrics,
  calculateRoutineRouteMetrics,
  estimateStorageUsage,
  formatBytes,
} from '@/lib/metrics';
import { compareMonthKeys, getMonthDataStatus, getMonthLabel, getMonthRecord } from '@/lib/months';
import { calculateRoutineConsistencyStreak } from '@/lib/routineHistory';
import { AUTH_PROVIDERS } from '@/lib/authProviders';
import { INTEGRATIONS } from '@/lib/oauth';
import { readLocalStorageEntries } from '@/lib/storage';
import { useClientValue } from '@/lib/useClientValue';
import type { MonthKey } from '@/types/finance';

/* ------------------------------- Visão Geral ------------------------------- */

export function OverviewMetricsPanel() {
  const { financeData, routineData, selectedMonthKey, performancePrefs, entitlements } = useLifeOs();
  const showFinance = entitlements.can('finance');
  const showRoutine = entitlements.can('routine');
  const record = getMonthRecord(financeData, selectedMonthKey);
  const fin = calculateFinanceRouteMetrics(record);
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });
  const goals = calculateConsolidatedFinancialGoals(financeData.goals, record, performancePrefs.monthlySavingsTarget);
  const plannedAhead = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => compareMonthKeys(k, selectedMonthKey) > 0 && getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  return (
    <MetricsPanel title="Panorama do mês" description={record.label} icon={<Gauge />}>
      {showFinance && (
        <StatTile
          label="Entradas do mês"
          icon={<TrendingUp />}
          tone="emerald"
          value={formatBRL(fin.totalIncomes)}
          hint="Receitas registradas"
        />
      )}
      {showFinance && (
        <StatTile
          label="Saídas do mês"
          icon={<Wallet />}
          tone="rose"
          value={formatBRL(fin.totalExpenses)}
          hint="Despesas totais do mês"
        />
      )}
      {showFinance && (
        <StatTile
          label="Taxa de poupança"
          icon={<PiggyBank />}
          tone={fin.savingsRate >= 20 ? 'emerald' : fin.savingsRate >= 0 ? 'amber' : 'rose'}
          value={formatPercent(fin.savingsRate)}
          progress={Math.max(0, fin.savingsRate)}
          hint={`Sobra de ${formatBRL(fin.surplus)}`}
        />
      )}
      {showRoutine && (
        <StatTile
          label="Índice da rotina"
          icon={<Activity />}
          tone={adherence.combinedIndex >= performancePrefs.consistencyTargetPercent ? 'emerald' : 'cyan'}
          value={formatPercent(adherence.combinedIndex)}
          progress={adherence.combinedIndex}
          hint={`Meta de constância ${performancePrefs.consistencyTargetPercent}%`}
        />
      )}
      {showFinance && entitlements.can('goals') && (
        <StatTile
          label="Metas atingidas"
          icon={<Target />}
          tone="violet"
          value={`${goals.metCount}/${goals.goalRows.length}`}
          progress={goals.overallPercent}
          hint={`${formatPercent(goals.overallPercent)} do planejado`}
        />
      )}
      {showFinance && entitlements.can('goals') && (
        <StatTile
          label="Acumulado em metas"
          icon={<PiggyBank />}
          tone="cyan"
          value={formatBRL(goals.totalAchieved)}
          hint={`Alvo total: ${formatBRL(goals.totalPlanned)}`}
        />
      )}
      {showFinance && (
        <StatTile
          label="Contas pendentes"
          icon={<Receipt />}
          tone={fin.pendingCount > 0 ? 'amber' : 'emerald'}
          value={formatBRL(fin.pendingAmount)}
          hint={`${fin.pendingCount} ${fin.pendingCount === 1 ? 'conta' : 'contas'} em aberto`}
        />
      )}
      {showFinance && (
        <StatTile
          label="Pago no mês"
          icon={<CheckCircle2 />}
          tone="cyan"
          value={formatPercent(fin.paidPercent)}
          progress={fin.paidPercent}
          hint={`${formatBRL(fin.paidAmount)} de ${formatBRL(fin.totalExpenses)}`}
        />
      )}
      {showFinance && (
        <StatTile
          label="Meses à frente"
          icon={<CalendarRange />}
          tone="neutral"
          value={plannedAhead}
          hint={plannedAhead > 0 ? 'Planejados após este mês' : 'Nenhum mês futuro planejado'}
        />
      
      )}
</MetricsPanel>
  );
}

/* -------------------------------- Financeiro ------------------------------- */

export function FinanceMetricsPanel() {
  const { financeData, selectedMonthKey } = useLifeOs();
  const record = getMonthRecord(financeData, selectedMonthKey);
  const m = calculateFinanceRouteMetrics(record);

  return (
    <MetricsPanel title="Métricas financeiras" description={record.label} icon={<Wallet />}>
      <StatTile label="Entradas do mês" icon={<TrendingUp />} tone="emerald" value={formatBRL(m.totalIncomes)} hint="Total de receitas" />
      <StatTile label="Saídas do mês" icon={<Wallet />} tone="rose" value={formatBRL(m.totalExpenses)} hint="Total de despesas" />
      <StatTile label="Sobra líquida" icon={<PiggyBank />} tone={m.surplus >= 0 ? 'emerald' : 'rose'} value={formatBRL(m.surplus)} hint={m.surplus >= 0 ? 'Saldo positivo no mês' : 'Déficit no mês'} />
      <StatTile
        label="Taxa de poupança"
        icon={<PiggyBank />}
        tone={m.savingsRate >= 20 ? 'emerald' : m.savingsRate >= 0 ? 'amber' : 'rose'}
        value={formatPercent(m.savingsRate)}
        progress={Math.max(0, m.savingsRate)}
        hint={`Sobra: ${formatBRL(m.surplus)}`}
      />
      <StatTile
        label="Fixos · Variáveis · Metas"
        icon={<Layers />}
        tone="cyan"
        value={
          <span className="text-base sm:text-lg">
            {Math.round(m.fixedPercent)}% · {Math.round(m.variablePercent)}% · {Math.round(m.goalsPercent)}%
          </span>
        }
        segments={[
          { label: 'Fixos', percent: m.fixedPercent, tone: 'cyan' },
          { label: 'Variáveis', percent: m.variablePercent, tone: 'amber' },
          { label: 'Metas', percent: m.goalsPercent, tone: 'violet' },
        ]}
        hint={
          <span className="flex flex-wrap gap-x-2">
            <span className="text-cyan-600 dark:text-cyan-400">■ Fixos</span>
            <span className="text-amber-600 dark:text-amber-400">■ Var.</span>
            <span className="text-violet-600 dark:text-violet-400">■ Metas</span>
          </span>
        }
      />
      <StatTile
        label="Pago vs. pendente"
        icon={<CheckCircle2 />}
        tone="emerald"
        value={formatPercent(m.paidPercent)}
        progress={m.paidPercent}
        hint={`${formatBRL(m.paidAmount)} pagos · ${formatBRL(m.pendingAmount)} pendentes`}
      />
      <StatTile
        label="Pendências"
        icon={<Receipt />}
        tone={m.pendingCount > 0 ? 'amber' : 'emerald'}
        value={m.pendingCount}
        hint={m.pendingCount > 0 ? `${formatBRL(m.pendingAmount)} a pagar` : 'Tudo quitado'}
      />
      <StatTile label="Custos fixos" icon={<CalendarClock />} tone="cyan" value={formatBRL(m.fixedAmount)} hint="Contas recorrentes do mês" />
      <StatTile label="Destinado a metas" icon={<Target />} tone="violet" value={formatBRL(m.goalsAmount)} hint="Aportes e reservas" />
    </MetricsPanel>
  );
}

/* --------------------------------- Rotina ---------------------------------- */

export function RoutineMetricsPanel() {
  const { routineData, weekStartDate, performancePrefs } = useLifeOs();
  const m = calculateRoutineRouteMetrics(routineData);
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });
  const streak = calculateRoutineConsistencyStreak(routineData, weekStartDate);
  const completedWeeklyCount = routineData.weeklyTasks.filter((t) => t.isCompleted).length;
  const totalWeeklyCount = routineData.weeklyTasks.length;
  const perfMetrics = calculatePerformanceRouteMetrics(
    { year: 2026, months: {}, goals: [], fixedBills: [] },
    routineData,
    '2026-01',
  );
  const top = m.hoursByCategory.slice(0, 5);

  return (
    <div className="space-y-3">
      <MetricsPanel title="Métricas da rotina" description={routineData.weekLabel} icon={<Activity />}>
        <StatTile label="Aderência diária" icon={<CheckCircle2 />} tone="emerald" value={formatPercent(m.dailyAdherence)} progress={m.dailyAdherence} hint="Média de dias marcados nos hábitos" />
        <StatTile label="Aderência semanal" icon={<CalendarRange />} tone="cyan" value={formatPercent(m.weeklyAdherence)} progress={m.weeklyAdherence} hint="Progresso das tarefas da semana" />
        <StatTile
          label="Índice combinado"
          icon={<Gauge />}
          tone={adherence.combinedIndex >= performancePrefs.consistencyTargetPercent ? 'emerald' : 'cyan'}
          value={formatPercent(adherence.combinedIndex)}
          progress={adherence.combinedIndex}
          hint={`Meta de constância ${performancePrefs.consistencyTargetPercent}%`}
        />
        <StatTile
          label="Consistência"
          icon={<ShieldCheck />}
          tone="violet"
          value={`${m.habitsOnTarget}/${m.habitsTotal}`}
          progress={m.consistencyPercent}
          hint={
            streak.totalRecordedWeeks > 1
              ? `${streak.consecutiveWeeks} sem. seguidas ≥60% (${streak.totalRecordedWeeks} no histórico)`
              : 'Hábitos que bateram a meta semanal'
          }
        />
        <StatTile label="Melhor sequência" icon={<Flame />} tone="amber" value={`${m.bestStreak} ${m.bestStreak === 1 ? 'dia' : 'dias'}`} hint="Dias seguidos de um mesmo hábito" />
        <StatTile label="Dias ativos" icon={<CalendarClock />} tone="neutral" value={`${m.activeDays}/7`} progress={(m.activeDays / 7) * 100} hint="Dias com ao menos um hábito" />
        <StatTile
          label="Tarefas concluídas"
          icon={<Target />}
          tone="emerald"
          value={`${completedWeeklyCount}/${totalWeeklyCount}`}
          progress={totalWeeklyCount > 0 ? (completedWeeklyCount / totalWeeklyCount) * 100 : 0}
          hint="Tarefas semanais finalizadas"
        />
        <StatTile label="Horas alocadas" icon={<Clock />} tone="cyan" value={`${formatNumberBR(m.totalHours)} h`} hint={top[0] ? `Mais tempo: ${top[0].label}` : 'Nenhum bloco na grade'} />
        <StatTile
          label="Metas de performance"
          icon={<Rocket />}
          tone="violet"
          value={formatPercent(perfMetrics.performanceGoalsAvg)}
          progress={perfMetrics.performanceGoalsAvg}
          hint={`${routineData.performanceGoals.length} metas acompanhadas`}
        />
      </MetricsPanel>

      {top.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:p-4">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Horas por bloco / categoria</p>
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {top.map((cat) => (
              <div key={cat.id} className="min-w-0">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                    <span className="truncate">{cat.label}</span>
                  </span>
                  <span className="shrink-0 font-medium text-[var(--text-primary)] tabular-nums">
                    {formatNumberBR(cat.hours)} h · {Math.round(cat.percent)}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div className="h-full rounded-full" style={{ width: `${cat.percent}%`, backgroundColor: cat.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Performance ------------------------------- */

export function PerformanceMetricsPanel() {
  const { financeData, routineData, selectedMonthKey, performancePrefs } = useLifeOs();
  const m = calculatePerformanceRouteMetrics(financeData, routineData, selectedMonthKey);
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });
  const series = adherence.quarterlySeries;
  const first = series[0]?.percent ?? 0;
  const last = series.at(-1)?.percent ?? 0;
  const trend = last - first;

  return (
    <MetricsPanel title="Ritmo rumo às metas" description={`Referência: ${getMonthLabel(selectedMonthKey)}`} icon={<Rocket />}>
      <StatTile
        label="Velocidade mensal"
        icon={<TrendingUp />}
        tone="emerald"
        value={formatBRL(m.totalMonthlyVelocity)}
        hint="Aporte líquido médio/mês (6 meses)"
      />
      <StatTile label="Gap restante" icon={<Hourglass />} tone="amber" value={formatBRL(m.totalRemaining)} hint={`${financeData.goals.length} metas financeiras`} />
      <StatTile
        label="Projeção de conclusão"
        icon={<CalendarRange />}
        tone="violet"
        value={<span className="text-base sm:text-lg">{m.projectedCompletion ? getMonthLabel(m.projectedCompletion) : financeData.goals.length === 0 ? '—' : 'Sem ritmo'}</span>}
        hint={m.projectedCompletion ? 'Todas as metas no ritmo atual' : 'Alguma meta sem aportes recentes'}
      />
      <StatTile
        label="Metas no prazo"
        icon={<Target />}
        tone={m.goalsWithDeadline > 0 && m.goalsOnTrack === m.goalsWithDeadline ? 'emerald' : 'amber'}
        value={m.goalsWithDeadline > 0 ? `${m.goalsOnTrack}/${m.goalsWithDeadline}` : '—'}
        progress={m.goalsWithDeadline > 0 ? (m.goalsOnTrack / m.goalsWithDeadline) * 100 : undefined}
        hint="Considerando prazo × velocidade"
      />
      <StatTile
        label="Metas de performance"
        icon={<Gauge />}
        tone="cyan"
        value={formatPercent(m.performanceGoalsAvg)}
        progress={m.performanceGoalsAvg}
        hint={m.lateGoals > 0 ? `${m.lateGoals} atrasada(s)` : 'Nenhuma atrasada'}
      />
      <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Evolução da consistência</span>
          <span className={`text-xs font-semibold tabular-nums ${trend >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {trend >= 0 ? '+' : ''}
            {trend.toFixed(1).replace('.', ',')} pp
          </span>
        </div>
        <div className="flex h-12 items-end gap-1.5" role="img" aria-label={`Consistência por período: ${series.map((p) => `${p.label} ${p.percent}%`).join(', ')}`}>
          {series.map((p) => (
            <div key={p.label} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t bg-cyan-500/70" style={{ height: `${Math.max(4, (p.percent / 100) * 40)}px` }} title={`${p.label}: ${p.percent}%`} />
              <span className="text-[9px] text-[var(--text-muted)]">{p.label}</span>
            </div>
          ))}
        </div>
      </div>
    </MetricsPanel>
  );
}

/* ------------------------------ Configurações ------------------------------ */

export function SettingsMetricsPanel() {
  const { authSession, integrationsDraft, financeData, accountProfile } = useLifeOs();
  // Relido a cada render (o painel re-renderiza quando algo persistido muda)
  const usageKey = useClientValue(() => {
    const u = estimateStorageUsage(readLocalStorageEntries());
    return `${u.bytes}:${u.keys}`;
  }, '0:0');
  const usage = useMemo(() => {
    const [bytes, keys] = usageKey.split(':').map(Number);
    const base = estimateStorageUsage([]);
    return { ...base, bytes, keys, percent: Math.round((bytes / base.quotaBytes) * 1000) / 10 };
  }, [usageKey]);

  const connections = useMemo(() => Object.values(integrationsDraft.connections), [integrationsDraft]);
  const connected = connections.filter((c) => c.status === 'connected').length;
  const partial = connections.filter((c) => c.status === 'partial' || c.status === 'awaiting_callback').length;
  const monthsWithData = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  const sessionLabel = authSession.isAuthenticated
    ? authSession.mode === 'demo'
      ? 'Local / demo'
      : AUTH_PROVIDERS[authSession.provider ?? 'google'].name
    : 'Encerrada';
  const lastLogin = authSession.lastLoginAt
    ? formatDateTimeBR(authSession.lastLoginAt, accountProfile.timezone)
    : null;

  return (
    <MetricsPanel title="Status do sistema" icon={<ShieldCheck />} columns={2}>
      <StatTile
        label="Sessão"
        icon={<ShieldCheck />}
        tone={authSession.isAuthenticated ? 'emerald' : 'rose'}
        value={sessionLabel}
        hint={lastLogin ? `Último acesso ${lastLogin}` : authSession.email || 'Sem login registrado'}
      />
      <StatTile
        label="Armazenamento local"
        icon={<Database />}
        tone={usage.percent > 80 ? 'rose' : usage.percent > 50 ? 'amber' : 'cyan'}
        value={formatBytes(usage.bytes)}
        progress={Math.max(usage.percent, usage.bytes > 0 ? 1 : 0)}
        hint={`${usage.keys} chaves · ${formatPercent(usage.percent)} de ~5 MB`}
      />
      <StatTile
        label="Integrações"
        icon={<PlugZap />}
        tone={connected > 0 ? 'emerald' : 'neutral'}
        value={`${connected}/${INTEGRATIONS.length}`}
        progress={(connected / INTEGRATIONS.length) * 100}
        hint={partial > 0 ? `${partial} com permissões pendentes` : connected > 0 ? 'Conectadas via OAuth (simulado)' : 'Nenhuma conectada'}
      />
      <StatTile label="Meses alocados" icon={<CalendarRange />} tone="violet" value={monthsWithData} hint="Com lançamentos ou planejados" />
    </MetricsPanel>
  );
}
