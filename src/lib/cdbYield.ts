export type IrRatePercent = 22.5 | 20 | 17.5 | 15;

export interface GoalCdbConfig {
  enabled: boolean;
  /** Percentual do CDI contratado (ex.: 100, 102, 110). */
  cdiPercent: number;
  /** Taxa CDI anual de referência em % (ex.: 10.65). */
  cdiAnnualRate: number;
  /** Alíquota da tabela regressiva de IR sobre o rendimento. */
  irRatePercent: IrRatePercent;
}

export interface CdbMonthlyYieldInput {
  /** Saldo atual acumulado na reserva/meta (BRL). */
  principal: number;
  /** Percentual do CDI (ex.: 100 = 100% do CDI). */
  cdiPercent: number;
  /** Taxa anual de referência do CDI em % (ex.: 10.65). */
  cdiAnnualRate: number;
  /** Alíquota de IR regressivo sobre o rendimento (22.5, 20, 17.5 ou 15). */
  irRatePercent: IrRatePercent;
  /** Valor alvo da meta (opcional, usado para projetar quanto falta). */
  targetAmount?: number;
  /** Aporte mensal recorrente estimado (opcional, padrão 0). */
  monthlyContribution?: number;
}

export interface CdbMonthlyYieldResult {
  /** Taxa anual bruta efetiva (ex.: 0.1065 para 100% de 10.65%). */
  effectiveAnnualRate: number;
  /** Taxa mensal bruta composta ((1 + taxaAnual) ** (1/12) - 1). */
  monthlyGrossRate: number;
  /** Taxa mensal líquida após IR. */
  monthlyNetRate: number;
  /** Rendimento bruto estimado em 1 mês (BRL). */
  grossMonthlyYield: number;
  /** Imposto de renda retido sobre o rendimento do mês (BRL). */
  irDiscount: number;
  /** Rendimento líquido estimado em 1 mês (BRL). */
  netMonthlyYield: number;
  /** Saldo projetado após 1 mês de rendimento líquido (BRL). */
  projectedBalanceNextMonth: number;
  /** Valor restante até a meta considerando o rendimento líquido do próximo mês. */
  remainingAfterNextMonthYield: number;
  /** Quantidade estimada de meses para atingir a meta considerando juros compostos (null se não alcançável em até 600 meses). */
  projectedMonthsToTarget: number | null;
}

export const DEFAULT_CDI_ANNUAL_RATE = 10.65;

export const DEFAULT_GOAL_CDB_CONFIG: GoalCdbConfig = {
  enabled: false,
  cdiPercent: 100,
  cdiAnnualRate: DEFAULT_CDI_ANNUAL_RATE,
  irRatePercent: 22.5,
};

export const IR_RATE_OPTIONS: ReadonlyArray<{
  value: IrRatePercent;
  label: string;
  shortLabel: string;
}> = [
  { value: 22.5, label: 'Até 180 dias (22,5% IR)', shortLabel: '22,5%' },
  { value: 20, label: '181 a 360 dias (20% IR)', shortLabel: '20%' },
  { value: 17.5, label: '361 a 720 dias (17,5% IR)', shortLabel: '17,5%' },
  { value: 15, label: 'Acima de 720 dias (15% IR)', shortLabel: '15%' },
];

export const VALID_IR_RATES: readonly IrRatePercent[] = [22.5, 20, 17.5, 15];

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calcula o rendimento mensal estimado de um CDB / Caixinha pós-fixado em % do CDI,
 * usando juros compostos mensais `((1 + taxaAnual) ** (1/12) - 1)` e desconto de IR regressivo.
 */
export function calculateCdbMonthlyYield(
  input: CdbMonthlyYieldInput,
): CdbMonthlyYieldResult {
  const principal = Math.max(0, Number.isFinite(input.principal) ? input.principal : 0);
  const cdiPercent = Math.max(0, Number.isFinite(input.cdiPercent) ? input.cdiPercent : 0);
  const cdiAnnualRate = Math.max(
    0,
    Number.isFinite(input.cdiAnnualRate) ? input.cdiAnnualRate : 0,
  );
  const irRate = Math.min(
    100,
    Math.max(0, Number.isFinite(input.irRatePercent) ? input.irRatePercent : 0),
  );
  const targetAmount = Math.max(
    0,
    Number.isFinite(input.targetAmount ?? 0) ? (input.targetAmount ?? 0) : 0,
  );
  const monthlyContribution = Math.max(
    0,
    Number.isFinite(input.monthlyContribution ?? 0) ? (input.monthlyContribution ?? 0) : 0,
  );

  const effectiveAnnualRate = (cdiAnnualRate / 100) * (cdiPercent / 100);
  const monthlyGrossRate =
    effectiveAnnualRate > 0 ? Math.pow(1 + effectiveAnnualRate, 1 / 12) - 1 : 0;
  const irFraction = irRate / 100;
  const monthlyNetRate = monthlyGrossRate * (1 - irFraction);

  const grossMonthlyYield = roundCurrency(principal * monthlyGrossRate);
  const irDiscount = roundCurrency(grossMonthlyYield * irFraction);
  const netMonthlyYield = roundCurrency(grossMonthlyYield - irDiscount);
  const projectedBalanceNextMonth = roundCurrency(principal + netMonthlyYield);

  const remainingAfterNextMonthYield =
    targetAmount > 0 ? roundCurrency(Math.max(0, targetAmount - projectedBalanceNextMonth)) : 0;

  let projectedMonthsToTarget: number | null = null;
  if (targetAmount > 0) {
    if (principal >= targetAmount) {
      projectedMonthsToTarget = 0;
    } else if (monthlyNetRate > 0 || monthlyContribution > 0) {
      let balance = principal;
      for (let month = 1; month <= 600; month += 1) {
        const monthYield = balance * monthlyNetRate;
        balance += monthYield + monthlyContribution;
        if (balance >= targetAmount) {
          projectedMonthsToTarget = month;
          break;
        }
        // Evita loop sem progresso quando saldo=0 e aporte=0
        if (monthYield <= 0 && monthlyContribution <= 0) {
          break;
        }
      }
    }
  }

  return {
    effectiveAnnualRate,
    monthlyGrossRate,
    monthlyNetRate,
    grossMonthlyYield,
    irDiscount,
    netMonthlyYield,
    projectedBalanceNextMonth,
    remainingAfterNextMonthYield,
    projectedMonthsToTarget,
  };
}
