export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatSignedBRL(value: number): string {
  const formatted = formatBRL(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

/**
 * Data/hora com locale e fuso explícitos: o mesmo ISO gera o mesmo texto
 * no servidor e no navegador (evita hydration mismatch por fuso/locale).
 */
export function formatDateTimeBR(iso: string, timeZone = 'America/Sao_Paulo'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).format(date);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** Número com casas fixas em pt-BR (determinístico, sem depender do locale do SO). */
export function formatNumberBR(value: number, fractionDigits = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
