import type { ExpenseItem } from '@/types/finance';

export type DueAlertStatus = 'OVERDUE' | 'DUE_SOON' | 'ON_TRACK';

export interface DueAlertsSummary {
  todayIso: string;
  upcomingDays: number;
  overdue: ExpenseItem[];
  dueSoon: ExpenseItem[];
  overdueTotal: number;
  dueSoonTotal: number;
  statusByExpenseId: Record<string, DueAlertStatus>;
}

function parseIsoDayUtc(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = Date.UTC(year, month - 1, day);
  return Number.isFinite(dt) ? dt : null;
}

export function diffDaysIso(targetIso: string, baseIso: string): number | null {
  const t = parseIsoDayUtc(targetIso);
  const b = parseIsoDayUtc(baseIso);
  if (t === null || b === null) return null;
  return Math.round((t - b) / 86_400_000);
}

/**
 * Classifica uma despesa pendente em relação à data atual (`todayIso`).
 */
export function classifyDueDate(
  dueDateIso: string,
  todayIso: string,
  upcomingDays = 3,
): DueAlertStatus {
  const diff = diffDaysIso(dueDateIso, todayIso);
  if (diff === null) return 'ON_TRACK';
  if (diff < 0) return 'OVERDUE';
  if (diff <= upcomingDays) return 'DUE_SOON';
  return 'ON_TRACK';
}

export function formatDueBadgeText(
  dueDateIso: string,
  todayIso: string,
  upcomingDays = 3,
): { status: DueAlertStatus; label: string } {
  const diff = diffDaysIso(dueDateIso, todayIso);
  if (diff === null) return { status: 'ON_TRACK', label: '' };
  if (diff < 0) {
    const daysLate = Math.abs(diff);
    return {
      status: 'OVERDUE',
      label: daysLate === 1 ? 'Vencida há 1 dia' : `Vencida há ${daysLate} dias`,
    };
  }
  if (diff === 0) {
    return { status: 'DUE_SOON', label: 'Vence hoje' };
  }
  if (diff <= upcomingDays) {
    return {
      status: 'DUE_SOON',
      label: diff === 1 ? 'Vence amanhã' : `Vence em ${diff} dias`,
    };
  }
  return { status: 'ON_TRACK', label: '' };
}

/**
 * Calcula o resumo de contas pendentes vencidas e a vencer nos próximos dias.
 */
export function calculateDueAlerts(
  expenses: ExpenseItem[],
  todayIso: string,
  upcomingDays = 3,
): DueAlertsSummary {
  const overdue: ExpenseItem[] = [];
  const dueSoon: ExpenseItem[] = [];
  const statusByExpenseId: Record<string, DueAlertStatus> = {};

  for (const exp of expenses) {
    if (exp.status !== 'PENDENTE') continue;
    const status = classifyDueDate(exp.dueDate, todayIso, upcomingDays);
    statusByExpenseId[exp.id] = status;
    if (status === 'OVERDUE') {
      overdue.push(exp);
    } else if (status === 'DUE_SOON') {
      dueSoon.push(exp);
    }
  }

  overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  dueSoon.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const overdueTotal =
    Math.round(overdue.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const dueSoonTotal =
    Math.round(dueSoon.reduce((s, e) => s + e.amount, 0) * 100) / 100;

  return {
    todayIso,
    upcomingDays,
    overdue,
    dueSoon,
    overdueTotal,
    dueSoonTotal,
    statusByExpenseId,
  };
}
