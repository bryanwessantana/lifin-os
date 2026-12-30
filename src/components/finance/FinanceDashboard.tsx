'use client';

import { ArrowRight, PiggyBank } from 'lucide-react';
import Link from 'next/link';
import { FinanceMetricsPanel } from '@/components/metrics/RouteMetrics';
import { buttonClasses } from '@/components/ui/Button';
import { PageContainer } from '@/components/ui/PageContainer';
import { FinancePageSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import { getMonthRecord } from '@/lib/months';
import { MonthSelector } from './MonthSelector';
import { TransactionsSection } from './TransactionsSection';

export function FinanceDashboard() {
  const {
    isHydrated,
    financeData,
    selectedMonthKey,
    entitlements,
    addTransaction,
    toggleTransactionStatus,
    updateTransaction,
    deleteTransaction,
  } = useLifeOs();

  if (!isHydrated) {
    return <FinancePageSkeleton />;
  }

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);

  return (
    <PageContainer>
      <MonthSelector
        showEmptyHint={false}
        actions={
          entitlements.can('goals') ? (
            <Link
              href="/goals"
              className={buttonClasses('secondary', 'sm')}
            >
              <PiggyBank className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ver Reservas &amp; Metas</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />

      <FinanceMetricsPanel />

      <TransactionsSection
        monthKey={selectedMonthKey}
        incomes={currentRecord.incomes}
        expenses={currentRecord.expenses}
        onAddTransaction={addTransaction}
        onToggleStatus={toggleTransactionStatus}
        onUpdateTransaction={updateTransaction}
        onDeleteTransaction={deleteTransaction}
      />
    </PageContainer>
  );
}
