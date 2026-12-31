import type { AppLanguage } from './i18n';
import type { WorkspaceType } from './workspaces';

export interface WorkspaceCopy {
  navByHref: Partial<Record<string, string>>;
  mobileByHref: Partial<Record<string, string>>;
  overviewSubtitle?: string;
  routineTabs: {
    focus: string;
    schedule: string;
    milestones: string;
    workouts: string;
    studies: string;
  };
  performancePanelTitle: string;
  consolidatedGoalsTitle: string;
  consolidatedGoalsDescription: string;
}

const PERSONAL_COPY_PT: WorkspaceCopy = {
  navByHref: {},
  mobileByHref: {},
  routineTabs: {
    focus: 'Foco Semanal',
    schedule: 'Grade Horária',
    milestones: 'Marcos & Prazos',
    workouts: 'Treinos',
    studies: 'Estudos',
  },
  performancePanelTitle: 'Evolução & ritmo rumo às metas',
  consolidatedGoalsTitle: 'Metas Financeiras: Alcançado vs. Faltante / Superado',
  consolidatedGoalsDescription:
    'Consolidado de metas acumuladas e da meta de sobra do mês selecionado.',
};

const PERSONAL_COPY_EN: WorkspaceCopy = {
  navByHref: {},
  mobileByHref: {},
  routineTabs: {
    focus: 'Weekly Focus',
    schedule: 'Schedule Grid',
    milestones: 'Milestones & Deadlines',
    workouts: 'Workouts',
    studies: 'Studies',
  },
  performancePanelTitle: 'Progress & pace toward goals',
  consolidatedGoalsTitle: 'Financial Goals: Achieved vs. Remaining / Exceeded',
  consolidatedGoalsDescription:
    'Consolidated accumulated goals and monthly net-savings target for the selected period.',
};

const BUSINESS_COPY_PT: WorkspaceCopy = {
  navByHref: {
    '/goals': 'Metas & OKRs',
    '/routine': 'Operação Semanal',
    '/routine/schedule': 'Agenda & Reuniões',
    '/performance': 'Indicadores da Equipe',
  },
  mobileByHref: {
    '/routine': 'Operação',
    '/performance': 'OKRs',
  },
  overviewSubtitle: 'Visão Geral',
  routineTabs: {
    focus: 'Prioridades da Equipe',
    schedule: 'Agenda & Reuniões',
    milestones: 'Marcos & Prazos',
    workouts: 'Treinos',
    studies: 'Estudos',
  },
  performancePanelTitle: 'Indicadores da Equipe & Ritmo de OKRs',
  consolidatedGoalsTitle: 'Metas & OKRs Financeiros: Alcançado vs. Alvo',
  consolidatedGoalsDescription:
    'Consolidado das metas empresariais acumuladas e da meta de caixa líquido do período.',
};

const BUSINESS_COPY_EN: WorkspaceCopy = {
  navByHref: {
    '/goals': 'Goals & OKRs',
    '/routine': 'Weekly Ops',
    '/routine/schedule': 'Calendar & Meetings',
    '/performance': 'Team Metrics',
  },
  mobileByHref: {
    '/routine': 'Ops',
    '/performance': 'OKRs',
  },
  overviewSubtitle: 'Overview',
  routineTabs: {
    focus: 'Team Priorities',
    schedule: 'Calendar & Meetings',
    milestones: 'Milestones & Deadlines',
    workouts: 'Workouts',
    studies: 'Studies',
  },
  performancePanelTitle: 'Team Metrics & OKR Pace',
  consolidatedGoalsTitle: 'Financial Goals & OKRs: Achieved vs. Target',
  consolidatedGoalsDescription:
    'Consolidated business goals and net cash target for the selected period.',
};

export function getWorkspaceCopy(
  type: WorkspaceType,
  language: AppLanguage = 'pt-BR',
): WorkspaceCopy {
  if (language === 'en') {
    return type === 'business' ? BUSINESS_COPY_EN : PERSONAL_COPY_EN;
  }
  return type === 'business' ? BUSINESS_COPY_PT : PERSONAL_COPY_PT;
}
