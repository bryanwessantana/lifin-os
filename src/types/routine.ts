export type DayOfWeek = 'SEG' | 'TER' | 'QUA' | 'QUI' | 'SEX' | 'SAB' | 'DOM';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'SEG',
  'TER',
  'QUA',
  'QUI',
  'SEX',
  'SAB',
  'DOM',
] as const;

export const DAY_LABELS: Record<DayOfWeek, string> = {
  SEG: 'Segunda',
  TER: 'Terça',
  QUA: 'Quarta',
  QUI: 'Quinta',
  SEX: 'Sexta',
  SAB: 'Sábado',
  DOM: 'Domingo',
};

export const TIME_SLOTS_30MIN = [
  '05:00',
  '05:30',
  '06:00',
  '06:30',
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
  '22:00',
  '22:30',
] as const;

export type TimeSlot = (typeof TIME_SLOTS_30MIN)[number];

export type RoutineCategoryId =
  | 'SONO_DESCANSO'
  | 'ESPIRITUAL'
  | 'TRABALHO'
  | 'ESTUDOS'
  | 'TREINO_SAUDE'
  | 'ROTINA_CASA'
  | 'LAZER_SOCIAL'
  | 'PLANEJAMENTO'
  | (string & {});

export interface RoutineCategoryConfig {
  id: RoutineCategoryId;
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
}

export interface ScheduleBlock {
  id: string;
  day: DayOfWeek;
  startTime: TimeSlot;
  durationSlots: number; // Quantidade de blocos de 30min (ex: 1 = 30min, 2 = 1h)
  title: string;
  category: RoutineCategoryId;
  notes?: string;
}

export const MILESTONE_STATUSES = ['pending', 'in_progress', 'completed', 'canceled'] as const;

export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

/**
 * Evento, marco ou prazo com data real. Diferente de `ScheduleBlock`,
 * não se repete e não aparece na grade semanal.
 */
export interface DatedMilestone {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (igual a startDate quando dura um dia)
  category: RoutineCategoryId;
  notes?: string;
  /** Ausente em dados anteriores ao campo; equivale a `pending`. */
  status?: MilestoneStatus;
}

export type TaskPriority = 'ALTA' | 'MEDIA' | 'BAIXA';

export interface WeeklyTask {
  id: string;
  title: string;
  category: RoutineCategoryId;
  day?: DayOfWeek;
  targetCount: number;
  completedCount: number;
  progressPercent: number; // 0 a 100
  isCompleted: boolean;
  priority: TaskPriority;
  notes?: string;
}

export interface DailyHabit {
  id: string;
  order: number;
  title: string;
  category: RoutineCategoryId;
  targetDaysPerWeek: number;
  days: Record<DayOfWeek, boolean>;
}

export type PlanType = 'ACADEMIA' | 'ARTE_MARCIAL' | 'ESTUDO';

export interface TrainingStudyItem {
  id: string;
  name: string;
  details: string; // Ex: "4x 8-10 reps" ou "2h foco + prática"
  completed?: boolean;
}

export interface TrainingStudyPlan {
  id: string;
  title: string;
  type: PlanType;
  scheduleDays: DayOfWeek[];
  durationMinutes: number;
  focus: string;
  items: TrainingStudyItem[];
}

export type PerformanceArea =
  | 'SAUDE'
  | 'CARREIRA_TECH'
  | 'EDUCACAO'
  | 'ESPIRITUAL'
  | 'FINANCAS';

export type GoalStatus = 'EM_ANDAMENTO' | 'CONCLUIDA' | 'ATRASADA' | 'PLANEJADA';

export interface PerformanceGoal {
  id: string;
  title: string;
  area: PerformanceArea;
  metricLabel: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  deadline: string;
  status: GoalStatus;
}

export interface RoadmapSubMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface RoadmapMilestone {
  id: string;
  title: string;
  completed: boolean;
  category: RoutineCategoryId;
  subMilestones?: RoadmapSubMilestone[];
}

export interface RoadmapPhase {
  id: string;
  phase: string;
  title: string;
  period: string;
  milestones: RoadmapMilestone[];
}

export interface RoutineWeekSnapshot {
  weekStartDate: string; // YYYY-MM-DD (segunda-feira)
  weekLabel: string;
  weeklyTasks: WeeklyTask[];
  dailyTasks: DailyHabit[];
  blocks: ScheduleBlock[];
  weeklyPercent: number;
  dailyPercent: number;
  combinedIndex: number;
  updatedAt: string;
  /** Semana ainda não aberta, que só guarda tarefas movidas para ela. */
  tasksOnly?: boolean;
}

export interface RoutineWeekData {
  weekLabel: string;
  scheduleStartTime?: TimeSlot;
  scheduleEndTime?: TimeSlot;
  /** Categorias das tarefas semanais, da grade horária e dos marcos. */
  categories: Record<string, RoutineCategoryConfig>;
  /** Categorias dos hábitos diários. Ausente enquanto forem iguais a `categories`. */
  dailyCategories?: Record<string, RoutineCategoryConfig>;
  blocks: ScheduleBlock[];
  /** Ausente em dados locais e backups anteriores aos marcos datados. */
  datedMilestones?: DatedMilestone[];
  weeklyTasks: WeeklyTask[];
  dailyTasks: DailyHabit[];
  trainingAndStudyPlans: TrainingStudyPlan[];
  performanceGoals: PerformanceGoal[];
  roadmap: RoadmapPhase[];
  weekHistory?: Record<string, RoutineWeekSnapshot>;
}
