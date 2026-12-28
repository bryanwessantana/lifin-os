import type { ExpenseCategory } from '@/types/finance';

export type BudgetHealthChartType = 'donut' | 'pie' | 'radial' | 'bar' | 'kpi';
export type PaymentMethodsChartType = 'bar' | 'donut' | 'pie' | 'column' | 'radial';
export type CategoryAllocationChartType = 'donut' | 'pie' | 'bar' | 'column' | 'radial';
export type AnnualEvolutionChartType = 'column' | 'line' | 'area';

export type DashboardWidgetId =
  | 'budgetHealth'
  | 'paymentMethods'
  | 'categoryAllocation'
  | 'annualEvolution';

export interface DashboardWidgetsVisibility {
  budgetHealth: boolean;
  paymentMethods: boolean;
  categoryAllocation: boolean;
  annualEvolution: boolean;
}

export interface DashboardChartPreferences {
  budgetHealth: BudgetHealthChartType;
  paymentMethods: PaymentMethodsChartType;
  categoryAllocation: CategoryAllocationChartType;
  annualEvolution: AnnualEvolutionChartType;
}

export interface DashboardSeriesColors {
  incomes: string;
  expenses: string;
  surplus: string;
}

export const DEFAULT_SERIES_COLORS: DashboardSeriesColors = {
  incomes: '#10b981',
  expenses: '#f43f5e',
  surplus: '#0891b2',
};

export const DEFAULT_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Dízimo e Ofertas': '#8b5cf6',
  Educação: '#3b82f6',
  Assinaturas: '#06b6d4',
  'Saúde e Academia': '#10b981',
  Alimentação: '#f59e0b',
  Suplementos: '#14b8a6',
  Transporte: '#6366f1',
  Moradia: '#ec4899',
  'Cartão de Crédito': '#f43f5e',
  Lazer: '#a855f7',
  'Reserva / Metas': '#0ea5e9',
  Imprevistos: '#ef4444',
  Outros: '#64748b',
};

export interface DashboardConfig {
  widgets: DashboardWidgetsVisibility;
  chartTypes: DashboardChartPreferences;
  seriesColors?: Partial<DashboardSeriesColors>;
  categoryColors?: Partial<Record<ExpenseCategory, string>>;
}

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  widgets: {
    budgetHealth: true,
    paymentMethods: true,
    categoryAllocation: true,
    annualEvolution: true,
  },
  chartTypes: {
    budgetHealth: 'donut',
    paymentMethods: 'bar',
    categoryAllocation: 'donut',
    annualEvolution: 'column',
  },
  seriesColors: { ...DEFAULT_SERIES_COLORS },
  categoryColors: {},
};
