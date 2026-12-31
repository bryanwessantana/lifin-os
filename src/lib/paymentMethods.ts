import type { PaymentMethod } from '@/types/finance';
import type { CustomPaymentMethod } from '@/types/performance';

export const DEFAULT_PAYMENT_METHODS: PaymentMethod[] = [
  'Pix',
  'Débito',
  'Crédito',
  'VR',
  'VT',
  'Boleto',
  'Cofrinho',
];

export const PAYMENT_CATEGORY_LABELS: Record<PaymentMethod, string> = {
  Pix: 'Conta / Pix',
  Débito: 'Cartão de Débito',
  Crédito: 'Cartão de Crédito',
  VR: 'Benefício (VR)',
  VT: 'Benefício (VT)',
  Boleto: 'Boleto / Fatura',
  Cofrinho: 'Reserva / Cofrinho',
};

const PM_TAG_RE = /\[PM:([^\]]+)\]\s*/;

/**
 * Codifica o nome da forma de pagamento personalizada em `notes`,
 * mantendo `paymentMethod` sempre compatível com o enum PostgreSQL e
 * preservando outras tags (como `[CC:...]` de Centro de Custo).
 */
export function encodeCustomPaymentNote(
  customName: string | undefined,
  existingNotes?: string,
): string | undefined {
  const cleanExisting = stripCustomPaymentTag(existingNotes);
  const trimmedName = customName?.replace(/[\[\]]/g, '').trim();
  if (!trimmedName) return cleanExisting || undefined;
  return cleanExisting ? `[PM:${trimmedName}] ${cleanExisting}` : `[PM:${trimmedName}]`;
}

export function extractCustomPaymentName(notes?: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(PM_TAG_RE);
  return match?.[1]?.trim() || null;
}

export function stripCustomPaymentTag(notes?: string | null): string {
  if (!notes) return '';
  return notes.replace(PM_TAG_RE, '').replace(/\s{2,}/g, ' ').trim();
}

export function formatPaymentMethodDisplay(
  paymentMethod: PaymentMethod,
  notes?: string | null,
): string {
  const custom = extractCustomPaymentName(notes);
  return custom ? `${custom}` : paymentMethod;
}

export interface PaymentMethodSelectOption {
  value: string;
  label: string;
  category: PaymentMethod;
  customName?: string;
}

export function buildPaymentMethodOptions(
  customMethods: CustomPaymentMethod[] = [],
): PaymentMethodSelectOption[] {
  const defaults: PaymentMethodSelectOption[] = DEFAULT_PAYMENT_METHODS.map((pm) => ({
    value: `std:${pm}`,
    label: pm,
    category: pm,
  }));

  const customs: PaymentMethodSelectOption[] = customMethods
    .filter((c) => c && c.name.trim())
    .map((c) => ({
      value: `custom:${c.id}`,
      label: `${c.name.trim()} (${c.category})`,
      category: c.category,
      customName: c.name.trim(),
    }));

  return [...defaults, ...customs];
}

/** Valor do select para formas personalizadas que não estão (mais) nas preferências. */
export const CURRENT_PAYMENT_VALUE = 'current';

/** Valor inicial do select de pagamento ao editar um lançamento existente. */
export function getPaymentMethodSelectValue(
  paymentMethod: PaymentMethod,
  notes: string | null | undefined,
  customMethods: CustomPaymentMethod[] = [],
): string {
  const customName = extractCustomPaymentName(notes);
  if (!customName) return `std:${paymentMethod}`;
  const saved = customMethods.find(
    (c) =>
      c.category === paymentMethod && c.name.trim().toLowerCase() === customName.toLowerCase(),
  );
  return saved ? `custom:${saved.id}` : CURRENT_PAYMENT_VALUE;
}

export function resolvePaymentMethodSelection(
  selectedValue: string,
  customMethods: CustomPaymentMethod[] = [],
): { paymentMethod: PaymentMethod; customName?: string } {
  if (selectedValue.startsWith('custom:')) {
    const id = selectedValue.slice('custom:'.length);
    const found = customMethods.find((c) => c.id === id);
    if (found) {
      return { paymentMethod: found.category, customName: found.name.trim() };
    }
  }
  if (selectedValue.startsWith('std:')) {
    const raw = selectedValue.slice('std:'.length) as PaymentMethod;
    if (DEFAULT_PAYMENT_METHODS.includes(raw)) {
      return { paymentMethod: raw };
    }
  }
  if (DEFAULT_PAYMENT_METHODS.includes(selectedValue as PaymentMethod)) {
    return { paymentMethod: selectedValue as PaymentMethod };
  }
  return { paymentMethod: 'Pix' };
}
