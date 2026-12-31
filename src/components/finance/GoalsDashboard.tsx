'use client';

import { ArrowRight, PiggyBank, Target, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { MonthSelector } from '@/components/finance/MonthSelector';
import { GoalsSection } from '@/components/finance/GoalsSection';
import { buttonClasses } from '@/components/ui/Button';
import { PageContainer } from '@/components/ui/PageContainer';
import { FinancePageSkeleton } from '@/components/ui/PageSkeletons';
import { StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateConsolidatedFinancialGoals,
  calculateGoalsMonthAndTotal,
} from '@/lib/calculations';
import { formatBRL, formatPercent, formatSignedBRL } from '@/lib/format';
import { getMonthRecord } from '@/lib/months';

export function GoalsDashboard() {
  const {
    isHydrated,
    financeData,
    selectedMonthKey,
    performancePrefs,
    addGoalMovement,
  } = useLifeOs();

  if (!isHydrated) {
    return <FinancePageSkeleton />;
  }

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const goalsMonthSummary = calculateGoalsMonthAndTotal(
    financeData.goals,
    selectedMonthKey,
  );
  const consolidated = calculateConsolidatedFinancialGoals(
    financeData.goals,
    currentRecord,
    performancePrefs.monthlySavingsTarget,
  );

  return (
    <PageContainer>
      <MonthSelector
        showEmptyHint={false}
        actions={
          <Link
            href="/finances"
            className={buttonClasses('secondary', 'sm')}
          >
            <span>Financeiro</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          compact
          featured
          label="Total acumulado"
          icon={<PiggyBank />}
          tone="cyan"
          value={formatBRL(consolidated.totalAchieved)}
          progress={consolidated.totalPlanned > 0 ? consolidated.overallPercent : 0}
          hint={
            consolidated.totalPlanned > 0
              ? `${formatPercent(consolidated.overallPercent)} de ${formatBRL(consolidated.totalPlanned)}`
              : 'Defina metas para acompanhar o progresso'
          }
        />

        <StatTile
          compact
          label="Movimentado no mês"
          icon={<TrendingUp />}
          tone={goalsMonthSummary.reservedInMonth >= 0 ? 'emerald' : 'amber'}
          value={formatSignedBRL(goalsMonthSummary.reservedInMonth)}
          hint="Aportes líquidos no mês selecionado"
        />

        <StatTile
          compact
          label="Alvo total"
          icon={<Target />}
          tone="violet"
          value={formatBRL(consolidated.totalPlanned)}
          hint={`${financeData.goals.length} ${financeData.goals.length === 1 ? 'meta cadastrada' : 'metas cadastradas'}`}
        />

        <StatTile
          compact
          label="Metas atingidas"
          icon={<Target />}
          tone="emerald"
          value={`${consolidated.metCount}/${consolidated.goalRows.length}`}
          hint={
            consolidated.unmetCount > 0
              ? `${consolidated.unmetCount} em andamento`
              : financeData.goals.length > 0
                ? 'Todas as metas concluídas'
                : 'Nenhuma meta criada'
          }
        />
      </div>

      <GoalsSection
        monthKey={selectedMonthKey}
        goals={financeData.goals}
        onAddGoalMovement={addGoalMovement}
      />
    </PageContainer>
  );
}
