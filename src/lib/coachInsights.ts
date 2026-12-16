import type {
  ConsolidatedFinancialSummary,
  MonthlyComparison,
  PeriodAdherenceSnapshots,
} from './calculations';
import { formatBRL, formatPercent } from './format';

export type CoachInsightSeverity = 'success' | 'warning' | 'critical' | 'info';

export interface CoachInsight {
  id: string;
  title: string;
  message: string;
  severity: CoachInsightSeverity;
  module: 'FINANCE' | 'ROUTINE' | 'GOALS';
}

export interface CoachContextInput {
  monthLabel: string;
  comparison: MonthlyComparison;
  consolidatedGoals: ConsolidatedFinancialSummary;
  adherence: PeriodAdherenceSnapshots;
  consistencyTarget: number;
}

/**
 * Motor local determinístico que analisa finanças do mês, metas e aderência da rotina
 * para gerar avisos objetivos e acionáveis sem depender de API externa.
 */
export function generateCoachInsights(input: CoachContextInput): CoachInsight[] {
  const insights: CoachInsight[] = [];
  const { current, previous, surplusDiff } = input.comparison;

  // 1. Impacto de despesas pendentes na sobra
  if (current.pendingExpenses > 0) {
    const remainingAfterPending = current.surplus;
    insights.push({
      id: 'pending-expenses',
      module: 'FINANCE',
      severity: remainingAfterPending >= 0 ? 'warning' : 'critical',
      title: `Contas pendentes em ${input.monthLabel}`,
      message: `Há ${formatBRL(current.pendingExpenses)} em despesas pendentes. Após quitá-las, a sobra prevista do mês será de ${formatBRL(remainingAfterPending)}.`,
    });
  }

  // 2. Gastos não planejados
  if (current.unplannedExpenses > 0) {
    const share =
      current.totalExpenses > 0
        ? (current.unplannedExpenses / current.totalExpenses) * 100
        : 0;
    insights.push({
      id: 'unplanned-expenses',
      module: 'FINANCE',
      severity: share >= 20 ? 'critical' : 'warning',
      title: 'Gastos não planejados detectados',
      message: `${formatBRL(current.unplannedExpenses)} (${formatPercent(share)} das saídas) ocorreram fora do planejamento em ${input.monthLabel}.`,
    });
  }

  // 3. Comparativo de sobra vs. mês anterior
  if (previous) {
    if (surplusDiff < -300) {
      insights.push({
        id: 'surplus-drop',
        module: 'FINANCE',
        severity: 'warning',
        title: 'Queda de sobra vs. mês anterior',
        message: `A sobra caiu ${formatBRL(Math.abs(surplusDiff))} em relação ao mês anterior. Vale revisar gastos variáveis ou aportes.`,
      });
    } else if (surplusDiff > 300) {
      insights.push({
        id: 'surplus-gain',
        module: 'FINANCE',
        severity: 'success',
        title: 'Melhora na sobra mensal',
        message: `Você gerou ${formatBRL(surplusDiff)} a mais de sobra em comparação ao mês anterior — excelente momento para reforçar uma meta.`,
      });
    }
  }

  // 4. Aderência da rotina vs. meta de constância
  const { combinedIndex, weeklyPercent, dailyPercent } = input.adherence;
  if (combinedIndex < input.consistencyTarget) {
    const gap = input.consistencyTarget - combinedIndex;
    const weaker =
      weeklyPercent < dailyPercent ? 'Weekly Tasks' : 'Daily Tasks (Seg–Dom)';
    insights.push({
      id: 'routine-below-target',
      module: 'ROUTINE',
      severity: gap >= 15 ? 'critical' : 'warning',
      title: `Rotina ${formatPercent(gap)} abaixo da meta`,
      message: `Índice combinado em ${formatPercent(combinedIndex)} (meta: ${input.consistencyTarget}%). O maior ponto de alavancagem agora está em ${weaker}.`,
    });
  } else {
    insights.push({
      id: 'routine-on-track',
      module: 'ROUTINE',
      severity: 'success',
      title: 'Constância acima da meta',
      message: `Índice combinado em ${formatPercent(combinedIndex)}, superando a meta de ${input.consistencyTarget}%.`,
    });
  }

  // 5. Metas financeiras abaixo do alvo
  const unmetGoals = input.consolidatedGoals.rows.filter(
    (r) => r.kind === 'GOAL' && !r.isMet,
  );
  if (unmetGoals.length > 0) {
    const topPriority = [...unmetGoals].sort(
      (a, b) => b.percentAchieved - a.percentAchieved,
    )[0];
    insights.push({
      id: 'goal-closest',
      module: 'GOALS',
      severity: 'info',
      title: `${unmetGoals.length} meta(s) em construção`,
      message: `A meta "${topPriority.name}" está em ${formatPercent(topPriority.percentAchieved)} (faltam ${formatBRL(Math.abs(topPriority.difference))}).`,
    });
  }

  return insights;
}
