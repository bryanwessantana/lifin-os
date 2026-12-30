import type {
  ExpenseItem,
  IncomeItem,
  MonthKey,
  MonthlyFinanceRecord,
} from '../types/finance';
import type { RoutineWeekData, WeeklyTask } from '../types/routine';

export interface MonthTemplate {
  id: string;
  name: string;
  description: string;
  incomes: Omit<IncomeItem, 'id' | 'monthKey' | 'date'>[];
  expenses: Omit<ExpenseItem, 'id' | 'monthKey' | 'dueDate' | 'paidDate'>[];
}

export interface WeekTemplate {
  id: string;
  name: string;
  description: string;
  weeklyTasks: Omit<WeeklyTask, 'id'>[];
}

const MONTH_TEMPLATES_KEY = 'lifin-os:templates:month:v1';
const WEEK_TEMPLATES_KEY = 'lifin-os:templates:week:v1';

export const BUILTIN_MONTH_TEMPLATES: MonthTemplate[] = [
  {
    id: 'tpl-month-padrao',
    name: 'Mês Padrão',
    description: 'Salário + VR/VT + contas fixas essenciais + aporte na reserva.',
    incomes: [
      {
        description: 'Salário Mensal',
        category: 'Salário',
        amount: 4200,
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
      {
        description: 'Vale Refeição (VR)',
        category: 'Benefício',
        amount: 780,
        paymentMethod: 'VR',
        status: 'PAGO',
        isPlanned: true,
      },
      {
        description: 'Vale Transporte (VT)',
        category: 'Benefício',
        amount: 264,
        paymentMethod: 'VT',
        status: 'PAGO',
        isPlanned: true,
      },
    ],
    expenses: [
      {
        description: 'Dízimo (10%)',
        category: 'Dízimo e Ofertas',
        amount: 420,
        paymentMethod: 'Pix',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: true,
      },
      {
        description: 'Faculdade / Curso',
        category: 'Educação',
        amount: 310,
        paymentMethod: 'Crédito',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: true,
      },
      {
        description: 'Alimentação & Mercado',
        category: 'Alimentação',
        amount: 760,
        paymentMethod: 'VR',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: false,
      },
      {
        description: 'Aporte Reserva de Emergência',
        category: 'Reserva / Metas',
        amount: 600,
        paymentMethod: 'Cofrinho',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: false,
      },
    ],
  },
  {
    id: 'tpl-month-viagem',
    name: 'Mês de Viagem / Projeto',
    description: 'Inclui verba extra planejada para viagem, evento ou projeto especial.',
    incomes: [
      {
        description: 'Salário Mensal',
        category: 'Salário',
        amount: 4200,
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
      {
        description: 'Freelance Apoio Projeto',
        category: 'Freelance',
        amount: 900,
        paymentMethod: 'Pix',
        status: 'PENDENTE',
        isPlanned: true,
      },
    ],
    expenses: [
      {
        description: 'Dízimo (10%)',
        category: 'Dízimo e Ofertas',
        amount: 420,
        paymentMethod: 'Pix',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: true,
      },
      {
        description: 'Passagens / Hospedagem / Projeto',
        category: 'Lazer',
        amount: 1450,
        paymentMethod: 'Crédito',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: false,
      },
      {
        description: 'Alimentação Viagem',
        category: 'Alimentação',
        amount: 650,
        paymentMethod: 'Débito',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: false,
      },
    ],
  },
];

export const BUILTIN_WEEK_TEMPLATES: WeekTemplate[] = [
  {
    id: 'tpl-week-padrao',
    name: 'Semana Padrão',
    description: 'Equilíbrio entre treinos físicos, estudos, trabalho e revisão financeira.',
    weeklyTasks: [
      {
        title: 'Concluir módulo semanal da faculdade ou curso',
        category: 'ESTUDOS',
        day: 'SAB',
        targetCount: 3,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
      {
        title: 'Completar 3 treinos de Academia',
        category: 'TREINO_SAUDE',
        targetCount: 3,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
      {
        title: 'Praticar 2 sessões de cardio ou esporte',
        category: 'TREINO_SAUDE',
        targetCount: 2,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'MEDIA',
      },
      {
        title: 'Revisar orçamento e lançamentos da semana',
        category: 'PLANEJAMENTO',
        day: 'DOM',
        targetCount: 1,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
    ],
  },
  {
    id: 'tpl-week-pesada',
    name: 'Semana Intensa de Treinos e Estudos',
    description: 'Foco máximo em performance física, blocos extras de estudo e entregas.',
    weeklyTasks: [
      {
        title: 'Treinos de força + cardio extra (4 sessões)',
        category: 'TREINO_SAUDE',
        targetCount: 4,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
      {
        title: 'Modalidade esportiva ou corrida (2 sessões)',
        category: 'TREINO_SAUDE',
        targetCount: 2,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
      {
        title: 'Imersão em curso ou projeto pessoal (6 blocos)',
        category: 'ESTUDOS',
        day: 'SAB',
        targetCount: 6,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
      {
        title: 'Entrega antecipada de atividades da semana',
        category: 'ESTUDOS',
        day: 'QUA',
        targetCount: 2,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
    ],
  },
];

export function loadCustomMonthTemplates(): MonthTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MONTH_TEMPLATES_KEY);
    return raw ? (JSON.parse(raw) as MonthTemplate[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomMonthTemplate(template: MonthTemplate): MonthTemplate[] {
  const existing = loadCustomMonthTemplates();
  const next = [...existing, template];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MONTH_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function updateCustomMonthTemplate(template: MonthTemplate): MonthTemplate[] {
  const existing = loadCustomMonthTemplates();
  const next = existing.some((t) => t.id === template.id)
    ? existing.map((t) => (t.id === template.id ? template : t))
    : [...existing, template];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MONTH_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function renameCustomMonthTemplate(
  id: string,
  newName: string,
): MonthTemplate[] {
  const trimmed = newName.trim();
  const existing = loadCustomMonthTemplates();
  if (!trimmed) return existing;
  const next = existing.map((t) => (t.id === id ? { ...t, name: trimmed } : t));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MONTH_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function deleteCustomMonthTemplate(id: string): MonthTemplate[] {
  const existing = loadCustomMonthTemplates();
  const next = existing.filter((t) => t.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MONTH_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function loadCustomWeekTemplates(): WeekTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WEEK_TEMPLATES_KEY);
    return raw ? (JSON.parse(raw) as WeekTemplate[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomWeekTemplate(template: WeekTemplate): WeekTemplate[] {
  const existing = loadCustomWeekTemplates();
  const next = [...existing, template];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WEEK_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function updateCustomWeekTemplate(template: WeekTemplate): WeekTemplate[] {
  const existing = loadCustomWeekTemplates();
  const next = existing.some((t) => t.id === template.id)
    ? existing.map((t) => (t.id === template.id ? template : t))
    : [...existing, template];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WEEK_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function deleteCustomWeekTemplate(id: string): WeekTemplate[] {
  const existing = loadCustomWeekTemplates();
  const next = existing.filter((t) => t.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WEEK_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function buildRecordFromMonthTemplate(
  baseRecord: MonthlyFinanceRecord,
  monthKey: MonthKey,
  template: MonthTemplate,
  mode: 'merge' | 'replace' = 'merge',
): MonthlyFinanceRecord {
  const stamp = Date.now();
  const norm = (s: string) => s.trim().toLowerCase();

  const tplIncomes: IncomeItem[] = template.incomes.map((inc, idx) => ({
    ...inc,
    id: `inc-${monthKey}-tpl-${stamp}-${idx}`,
    monthKey,
    date: `${monthKey}-05`,
  }));

  const tplExpenses: ExpenseItem[] = template.expenses.map((exp, idx) => {
    const day = String(Math.min(28, 5 + idx * 3)).padStart(2, '0');
    const dueDate = `${monthKey}-${day}`;
    return {
      ...exp,
      id: `exp-${monthKey}-tpl-${stamp}-${idx}`,
      monthKey,
      dueDate,
      paidDate: exp.status === 'PAGO' ? dueDate : undefined,
    };
  });

  if (mode === 'replace') {
    return {
      ...baseRecord,
      incomes: tplIncomes,
      expenses: tplExpenses,
    };
  }

  // Modo merge: evita duplicar lançamentos já existentes no mês
  const nextIncomes = [...baseRecord.incomes];
  for (const inc of tplIncomes) {
    const exists = nextIncomes.some(
      (i) =>
        norm(i.description) === norm(inc.description) &&
        Math.abs(i.amount - inc.amount) < 0.01,
    );
    if (!exists) nextIncomes.push(inc);
  }

  const nextExpenses = [...baseRecord.expenses];
  for (const exp of tplExpenses) {
    const exists = nextExpenses.some(
      (e) =>
        norm(e.description) === norm(exp.description) &&
        Math.abs(e.amount - exp.amount) < 0.01,
    );
    if (!exists) nextExpenses.push(exp);
  }

  return {
    ...baseRecord,
    incomes: nextIncomes,
    expenses: nextExpenses,
  };
}

export function buildRoutineFromWeekTemplate(
  current: RoutineWeekData,
  template: WeekTemplate,
): RoutineWeekData {
  const stamp = Date.now();
  return {
    ...current,
    weeklyTasks: template.weeklyTasks.map((wt, idx) => ({
      ...wt,
      id: `wt-tpl-${stamp}-${idx}`,
    })),
  };
}
