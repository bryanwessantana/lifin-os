export interface PerformancePreferences {
  consistencyTargetPercent: number; // Meta de constância (ex: 85%)
  weeklyWeight: number; // Peso de Weekly Tasks (ex: 50)
  dailyWeight: number; // Peso de Daily Tasks (ex: 50)
  monthlySavingsTarget: number; // Meta de sobra mensal em BRL (padrão 0 até o usuário definir)
}

export const DEFAULT_PERFORMANCE_PREFS: PerformancePreferences = {
  consistencyTargetPercent: 85,
  weeklyWeight: 50,
  dailyWeight: 50,
  monthlySavingsTarget: 0,
};
