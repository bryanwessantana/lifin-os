import type { GoalCdbConfig } from '@/lib/cdbYield';
import type { PaymentMethod } from './finance';

export type BudgetRulePreset = '50-30-20' | '60-20-20' | '70-20-10' | 'custom';

export interface CustomPaymentMethod {
  id: string;
  name: string;
  /** Categoria base compatível com o enum do banco e relatórios. */
  category: PaymentMethod;
}

export interface CustomFinanceCategory {
  id: string;
  name: string;
  kind: 'EXPENSE' | 'INCOME';
  color: string;
}

export interface PerformancePreferences {
  /** Meta de constância semanal da rotina (10–100%). */
  consistencyTargetPercent: number;
  /** Peso de Weekly Tasks no índice combinado (0–100). */
  weeklyWeight: number;
  /** Peso de Daily Tasks no índice combinado (0–100). */
  dailyWeight: number;
  /** Meta de sobra mensal em BRL (0 = não definido). */
  monthlySavingsTarget: number;
  /** Meta de taxa de poupança sobre as entradas (0–100%). */
  savingsRateTargetPercent?: number;
  /** Teto mensal para gastos variáveis em BRL (0 = sem teto). */
  variableSpendingCap?: number;
  /** Regra de distribuição de orçamento (ex.: 50/30/20 ou personalizada). */
  budgetRulePreset?: BudgetRulePreset;
  /** % destinado a custos essenciais/fixos. */
  budgetNeedsPercent?: number;
  /** % destinado a estilo de vida/variáveis. */
  budgetWantsPercent?: number;
  /** % destinado a reservas/metas/investimentos. */
  budgetGoalsPercent?: number;
  /** Dias de antecedência para alertas de vencimento (1–15). */
  dueAlertDays?: number;
  /** Dia de fechamento/virada do ciclo financeiro (1–31). */
  billingCycleDay?: number;
  /** Formas de pagamento personalizadas definidas pelo usuário em Configurações. */
  customPaymentMethods?: CustomPaymentMethod[];
  /** Categorias personalizadas de despesas e receitas (nome + cor). */
  customCategories?: CustomFinanceCategory[];
  /** IDs de templates de mês ou semana temporariamente desabilitados. */
  disabledTemplateIds?: string[];
  /** Indica se o usuário dispensou o checklist de onboarding em /home. */
  onboardingDismissed?: boolean;
  /** Configuração opcional de rendimento CDB / Caixinha por ID da meta. */
  goalYieldConfigs?: Record<string, GoalCdbConfig>;
  /** Áreas personalizadas criadas pelo usuário em Metas de Performance. */
  customPerformanceAreas?: string[];
  /** Rótulo de área personalizada vinculada ao ID de cada Meta de Performance. */
  performanceGoalAreaLabels?: Record<string, string>;
}

export const DEFAULT_PERFORMANCE_PREFS: PerformancePreferences = {
  consistencyTargetPercent: 85,
  weeklyWeight: 50,
  dailyWeight: 50,
  monthlySavingsTarget: 0,
  savingsRateTargetPercent: 20,
  variableSpendingCap: 0,
  budgetRulePreset: '50-30-20',
  budgetNeedsPercent: 50,
  budgetWantsPercent: 30,
  budgetGoalsPercent: 20,
  dueAlertDays: 3,
  billingCycleDay: 1,
  customPaymentMethods: [],
  customCategories: [],
  disabledTemplateIds: [],
  onboardingDismissed: false,
  goalYieldConfigs: {},
  customPerformanceAreas: [],
  performanceGoalAreaLabels: {},
};
