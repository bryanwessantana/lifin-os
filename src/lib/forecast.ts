import type { TransactionStatus } from '../types/finance';

/**
 * Marcador opcional de lançamentos ainda não confirmados. Fica em `notes` como `[FC:...]`,
 * junto das tags `[PM:...]` e `[CC:...]`, sem exigir mudança no schema do banco.
 */
export const FORECAST_FLAGS = ['ESTIMATIVA', 'STANDBY'] as const;

export type ForecastFlag = (typeof FORECAST_FLAGS)[number];

/** Opções do seletor "Planejamento": Estimativa e Standby são variações de planejado. */
export type PlanningValue = 'PLANEJADO' | 'NAO_PLANEJADO' | ForecastFlag;

const FC_TAG_RE = /\[FC:([^\]]+)\]\s*/;

const PLANNING_LABELS: Record<PlanningValue, { pt: string; en: string }> = {
  PLANEJADO: { pt: 'Planejado', en: 'Planned' },
  NAO_PLANEJADO: { pt: 'Não planejado', en: 'Unplanned' },
  ESTIMATIVA: { pt: 'Estimativa', en: 'Estimate' },
  STANDBY: { pt: 'Standby', en: 'Standby' },
};

export function getPlanningLabel(value: PlanningValue, isEn = false): string {
  return PLANNING_LABELS[value][isEn ? 'en' : 'pt'];
}

export function isForecastFlag(value: unknown): value is ForecastFlag {
  return (FORECAST_FLAGS as readonly unknown[]).includes(value);
}

export function extractForecast(notes?: string | null): ForecastFlag | null {
  const flag = notes?.match(FC_TAG_RE)?.[1]?.trim();
  return isForecastFlag(flag) ? flag : null;
}

export function encodeForecastNote(
  flag: ForecastFlag | null | undefined,
  existingNotes?: string | null,
): string | undefined {
  const rest = (existingNotes ?? '').replace(FC_TAG_RE, '').trim();
  return [rest, flag ? `[FC:${flag}]` : ''].filter(Boolean).join(' ') || undefined;
}

/** Um lançamento já pago deixou de ser previsão, mesmo que a tag continue nas notas. */
export function getActiveForecast(item: {
  notes?: string | null;
  status: TransactionStatus;
}): ForecastFlag | null {
  return item.status === 'PENDENTE' ? extractForecast(item.notes) : null;
}

export function getPlanningValue(item: {
  isPlanned: boolean;
  notes?: string | null;
  status: TransactionStatus;
}): PlanningValue {
  return getActiveForecast(item) ?? (item.isPlanned ? 'PLANEJADO' : 'NAO_PLANEJADO');
}

export function resolvePlanning(
  value: PlanningValue,
  existingNotes?: string | null,
): { isPlanned: boolean; notes: string | undefined } {
  return {
    isPlanned: value !== 'NAO_PLANEJADO',
    notes: encodeForecastNote(isForecastFlag(value) ? value : null, existingNotes),
  };
}
