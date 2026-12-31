import { shiftMonthKey } from './months';
import type { MonthKey, MonthString } from '../types/finance';
import type { DatedMilestone, MilestoneStatus } from '../types/routine';

/** Posição no calendário, independente do status definido pelo usuário. */
export type MilestonePhase = 'past' | 'ongoing' | 'upcoming';

export interface MilestoneFilter {
  /** Ano (`YYYY`) ou `null` para todos. */
  year: string | null;
  /** Mês (`MM`) ou `null` para todos. */
  month: MonthString | null;
}

/** Ordem cronológica por início, término e título. */
export function sortMilestones(milestones: readonly DatedMilestone[]): DatedMilestone[] {
  return [...milestones].sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      a.endDate.localeCompare(b.endDate) ||
      a.title.localeCompare(b.title),
  );
}

export function getMilestonePhase(milestone: DatedMilestone, todayIso: string): MilestonePhase {
  if (milestone.endDate < todayIso) return 'past';
  return milestone.startDate > todayIso ? 'upcoming' : 'ongoing';
}

export function getMilestoneStatus(milestone: DatedMilestone): MilestoneStatus {
  return milestone.status ?? 'pending';
}

/** Encerrado: a data já passou ou o usuário concluiu/cancelou. */
export function isMilestoneClosed(milestone: DatedMilestone, todayIso: string): boolean {
  const status = getMilestoneStatus(milestone);
  return (
    status === 'completed' ||
    status === 'canceled' ||
    getMilestonePhase(milestone, todayIso) === 'past'
  );
}

/** Alternância de um clique: concluído volta a pendente; qualquer outro vira concluído. */
export function toggleMilestoneCompleted(milestone: DatedMilestone): DatedMilestone {
  return {
    ...milestone,
    status: getMilestoneStatus(milestone) === 'completed' ? 'pending' : 'completed',
  };
}

/** Dias corridos entre duas datas ISO (positivo quando `to` é posterior). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 864e5);
}

/** Um evento aparece em todo mês/ano que o período dele alcança, não só no de início. */
export function matchesMilestoneFilter(
  milestone: DatedMilestone,
  { year, month }: MilestoneFilter,
): boolean {
  const start = milestone.startDate.slice(0, 7) as MonthKey;
  const end = milestone.endDate.slice(0, 7) as MonthKey;
  if (year && month) {
    const key = `${year}-${month}`;
    return start <= key && key <= end;
  }
  if (year) return start.slice(0, 4) <= year && year <= end.slice(0, 4);
  if (!month) return true;
  // Mês em qualquer ano: 12 passos bastam para cobrir todos os meses do calendário
  for (let key = start, i = 0; key <= end && i < 12; key = shiftMonthKey(key, 1), i += 1) {
    if (key.slice(5) === month) return true;
  }
  return false;
}

/** Anos disponíveis no filtro: o atual e todos os alcançados pelos eventos. */
export function getMilestoneYears(
  milestones: readonly DatedMilestone[],
  todayIso: string,
): string[] {
  const years = new Set([todayIso.slice(0, 4)]);
  for (const m of milestones) {
    const end = Number(m.endDate.slice(0, 4));
    for (let y = Number(m.startDate.slice(0, 4)), i = 0; y <= end && i < 100; y += 1, i += 1) {
      years.add(String(y).padStart(4, '0'));
    }
  }
  return [...years].sort();
}
