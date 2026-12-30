/**
 * Helper para Centros de Custo / Projetos em lançamentos Business.
 * Armazena a tag `[CC:Nome]` dentro de `notes` (junto com `[PM:...]` se existir),
 * preservando compatibilidade total com o schema atual do PostgreSQL (Neon).
 */

export const SUGGESTED_COST_CENTERS = [
  'Operacional',
  'Comercial',
  'Marketing',
  'Produto / Tech',
  'Administrativo',
  'Projeto Cliente',
] as const;

const CC_TAG_RE = /\[CC:([^\]]+)\]\s*/;

export function extractCostCenter(notes?: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(CC_TAG_RE);
  return match?.[1]?.trim() || null;
}

export function stripCostCenterTag(notes?: string | null): string {
  if (!notes) return '';
  return notes.replace(CC_TAG_RE, '').replace(/\s{2,}/g, ' ').trim();
}

export function encodeCostCenterNote(
  costCenter: string | null | undefined,
  existingNotes?: string | null,
): string | undefined {
  const withoutOld = stripCostCenterTag(existingNotes);
  const cleaned = costCenter?.replace(/[\[\]]/g, '').trim().slice(0, 60);
  if (!cleaned) return withoutOld || undefined;
  return withoutOld ? `${withoutOld} [CC:${cleaned}]` : `[CC:${cleaned}]`;
}
