export type BudgetHealthChartType = 'donut' | 'bar' | 'kpi';
export type PaymentMethodsChartType = 'bar' | 'donut' | 'column';
export type CategoryAllocationChartType = 'donut' | 'bar' | 'column';
export type AnnualEvolutionChartType = 'line' | 'column';

export type DashboardWidgetId =
  | 'kpis'
  | 'budgetHealth'
  | 'paymentMethods'
  | 'categoryAllocation'
  | 'annualEvolution';

export interface DashboardWidgetsVisibility {
  kpis: boolean;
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

export interface DashboardConfig {
  widgets: DashboardWidgetsVisibility;
  chartTypes: DashboardChartPreferences;
}

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  widgets: {
    kpis: true,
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
};
