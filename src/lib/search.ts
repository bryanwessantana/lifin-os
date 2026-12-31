import { formatBRL } from './format';
import { getMonthLabel } from './months';
import { FEATURE_LABELS, SEARCH_KIND_FEATURES, getRouteFeature, type FeatureId } from './plans';
import { getDailyCategories } from './routineCategories';
import type { FinanceYearData, MonthKey } from '../types/finance';
import type { RoutineWeekData } from '../types/routine';

export type SearchEntryKind =
  | 'route'
  | 'action'
  | 'month'
  | 'income'
  | 'expense'
  | 'goal'
  | 'performance-goal'
  | 'task'
  | 'habit';

export interface SearchEntry {
  id: string;
  kind: SearchEntryKind;
  title: string;
  subtitle?: string;
  href?: string;
  monthKey?: MonthKey;
  /** Identificador de ação tratado pela UI (ex.: 'quick-add', 'toggle-theme'). */
  actionId?: string;
  keywords?: string;
  /** Preenchido quando o item exige uma feature fora do plano atual. */
  lockedFeature?: FeatureId;
}

export const SEARCH_GROUP_LABELS: Record<SearchEntryKind, string> = {
  action: 'Ações',
  route: 'Páginas',
  month: 'Meses',
  income: 'Entradas',
  expense: 'Saídas',
  goal: 'Metas financeiras',
  'performance-goal': 'Metas de performance',
  task: 'Tarefas semanais',
  habit: 'Hábitos',
};

export const ROUTE_ENTRIES: SearchEntry[] = [
  { id: 'route-home', kind: 'route', title: 'Visão Geral', href: '/home', keywords: 'dashboard inicio home' },
  { id: 'route-finance', kind: 'route', title: 'Financeiro', href: '/finances', keywords: 'lançamentos entradas saídas contas financeiro financas' },
  { id: 'route-goals', kind: 'route', title: 'Reservas & Metas', href: '/goals', keywords: 'reservas investimentos metas aportes cofrinho goals' },
  { id: 'route-routine', kind: 'route', title: 'Rotina · Foco Semanal', href: '/routine', keywords: 'hábitos tarefas foco rotina' },
  { id: 'route-routine-schedule', kind: 'route', title: 'Rotina · Grade Horária', href: '/routine/schedule', keywords: 'agenda grade horários blocos templates rotina' },
  { id: 'route-routine-milestones', kind: 'route', title: 'Rotina · Marcos & Prazos', href: '/routine/milestones', keywords: 'eventos marcos prazos datas calendário deadline milestones rotina' },
  { id: 'route-routine-workouts', kind: 'route', title: 'Rotina · Treinos', href: '/routine/workouts', keywords: 'treinos academia exercícios workouts rotina' },
  { id: 'route-routine-studies', kind: 'route', title: 'Rotina · Estudos', href: '/routine/studies', keywords: 'estudos cursos módulos faculdade studies rotina' },
  { id: 'route-performance', kind: 'route', title: 'Performance', href: '/performance', keywords: 'metas aderência consistência goals' },
  { id: 'route-assistant', kind: 'route', title: 'Assistente IA', href: '/assistant', keywords: 'ia ai copiloto chat automacao assistente' },
  { id: 'route-settings', kind: 'route', title: 'Conta & Perfil', href: '/settings', keywords: 'configurações foto avatar perfil settings' },
  { id: 'route-appearance', kind: 'route', title: 'Aparência & Dashboard', href: '/settings/appearance', keywords: 'tema densidade widgets aparencia' },
  { id: 'route-rules', kind: 'route', title: 'Regras & Metas', href: '/settings/rules', keywords: 'pesos meta sobra regras' },
  { id: 'route-data', kind: 'route', title: 'Dados & Backup', href: '/settings/data', keywords: 'exportar importar json xlsx backup dados' },
  { id: 'route-banks', kind: 'route', title: 'Contas Bancárias & Extratos', href: '/settings/banks', keywords: 'banco extrato ofx csv nubank sicoob itau inter open finance' },
  { id: 'route-plan', kind: 'route', title: 'Plano & Recursos', href: '/settings/plan', keywords: 'assinatura upgrade finanças rotina completo ia copiloto plano' },
  { id: 'route-team', kind: 'route', title: 'Equipe & Assentos', href: '/settings/team', keywords: 'equipe time membros convites business cnpj assentos team' },
  { id: 'route-ai', kind: 'route', title: 'IA & Automações', href: '/settings/ai', keywords: 'ia groq gemini claude openrouter byok automacoes' },
  { id: 'route-integrations', kind: 'route', title: 'Integrações (OAuth)', href: '/settings/integrations', keywords: 'google outlook calendário email ia lembretes integracoes' },
  { id: 'route-login', kind: 'route', title: 'Login & Sessão', href: '/login', keywords: 'entrar sair conta' },
];

/** Remove acentos e normaliza para comparação. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export function buildSearchIndex(
  finance: FinanceYearData,
  routine: RoutineWeekData,
  actions: SearchEntry[] = [],
): SearchEntry[] {
  const entries: SearchEntry[] = [...actions, ...ROUTE_ENTRIES];

  const monthKeys = Object.keys(finance.months).sort() as MonthKey[];
  for (const key of monthKeys) {
    const rec = finance.months[key];
    for (const inc of rec.incomes) {
      entries.push({
        id: `inc-${inc.id}`,
        kind: 'income',
        title: inc.description,
        subtitle: `${formatBRL(inc.amount)} · ${inc.category} · ${getMonthLabel(key)}`,
        href: '/finances',
        monthKey: key,
        keywords: `${inc.paymentMethod} ${inc.status}`,
      });
    }
    for (const exp of rec.expenses) {
      entries.push({
        id: `exp-${exp.id}`,
        kind: 'expense',
        title: exp.description,
        subtitle: `${formatBRL(exp.amount)} · ${exp.category} · ${getMonthLabel(key)}`,
        href: '/finances',
        monthKey: key,
        keywords: `${exp.paymentMethod} ${exp.status} ${exp.isFixed ? 'fixa' : 'variável'}`,
      });
    }
  }

  for (const goal of finance.goals) {
    entries.push({
      id: `goal-${goal.id}`,
      kind: 'goal',
      title: goal.name,
      subtitle: `Meta de ${formatBRL(goal.targetAmount)} · ${goal.category}`,
      href: '/goals',
      keywords: goal.priority,
    });
  }

  for (const g of routine.performanceGoals) {
    entries.push({
      id: `pgoal-${g.id}`,
      kind: 'performance-goal',
      title: g.title,
      subtitle: `${g.currentValue}/${g.targetValue} ${g.unit} · ${g.metricLabel}`,
      href: '/performance',
    });
  }

  for (const t of routine.weeklyTasks) {
    entries.push({
      id: `task-${t.id}`,
      kind: 'task',
      title: t.title,
      subtitle: `${t.completedCount}/${t.targetCount} · ${routine.categories[t.category]?.label ?? t.category}${t.isCompleted ? ' · concluída' : ''}`,
      href: '/routine',
    });
  }

  for (const h of routine.dailyTasks) {
    entries.push({
      id: `habit-${h.id}`,
      kind: 'habit',
      title: h.title,
      subtitle: `Meta ${h.targetDaysPerWeek}x/semana · ${getDailyCategories(routine)[h.category]?.label ?? h.category}`,
      href: '/routine',
    });
  }

  return entries;
}

/**
 * Filtra por todos os termos (AND), sem acento e sem caixa.
 * Ordena: título começando com a busca > título contendo > demais campos.
 */
export function filterSearchEntries(
  entries: SearchEntry[],
  query: string,
  limit = 50,
): SearchEntry[] {
  const q = normalizeSearchText(query);
  if (!q) return entries.filter((e) => e.kind === 'action' || e.kind === 'route').slice(0, limit);
  const terms = q.split(/\s+/).filter(Boolean);

  const scored: Array<{ entry: SearchEntry; score: number }> = [];
  for (const entry of entries) {
    const title = normalizeSearchText(entry.title);
    const haystack = `${title} ${normalizeSearchText(entry.subtitle ?? '')} ${normalizeSearchText(entry.keywords ?? '')} ${normalizeSearchText(SEARCH_GROUP_LABELS[entry.kind])}`;
    if (!terms.every((t) => haystack.includes(t))) continue;
    const score = title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2;
    scored.push({ entry, score });
  }

  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.entry);
}

/**
 * Aplica o plano ao índice da busca: dados de features fora do plano somem;
 * páginas e ações continuam visíveis, marcadas como bloqueadas (upgrade).
 */
export function applySearchEntitlements(
  entries: SearchEntry[],
  can: (feature: FeatureId) => boolean,
  actionFeatures: Record<string, FeatureId> = {},
): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const entry of entries) {
    const feature =
      entry.kind === 'route'
        ? entry.href
          ? getRouteFeature(entry.href)
          : null
        : entry.kind === 'action'
          ? (actionFeatures[entry.actionId ?? ''] ?? null)
          : (SEARCH_KIND_FEATURES[entry.kind] ?? null);
    if (!feature || can(feature)) {
      out.push(entry);
    } else if (entry.kind === 'route' || entry.kind === 'action') {
      out.push({ ...entry, lockedFeature: feature, subtitle: `Fora do plano · ${FEATURE_LABELS[feature]}` });
    }
  }
  return out;
}
