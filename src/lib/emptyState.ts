import { routineCategories } from '../mocks/routine2026';
import type {
  FinanceYearData,
  MonthKey,
  MonthlyFinanceRecord,
  MonthNumber,
  MonthString,
} from '../types/finance';
import type { RoutineWeekData } from '../types/routine';

const MONTH_NAMES: Record<MonthString, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

const MONTH_STRINGS: readonly MonthString[] = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
];

export function createEmptyFinanceYearData(year = 2026): FinanceYearData {
  const months = {} as Record<MonthKey, MonthlyFinanceRecord>;

  MONTH_STRINGS.forEach((mStr, idx) => {
    const monthKey: MonthKey = `${year}-${mStr}`;
    months[monthKey] = {
      monthKey,
      year,
      month: (idx + 1) as MonthNumber,
      label: `${MONTH_NAMES[mStr]} ${year}`,
      incomes: [],
      expenses: [],
    };
  });

  return {
    year,
    fixedBills: [],
    months,
    goals: [],
  };
}

export function createEmptyRoutineWeekData(): RoutineWeekData {
  return {
    weekLabel: 'Semana Atual',
    categories: routineCategories,
    blocks: [],
    datedMilestones: [],
    weeklyTasks: [],
    dailyTasks: [],
    trainingAndStudyPlans: [],
    performanceGoals: [],
    roadmap: [],
  };
}
