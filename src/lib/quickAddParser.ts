import type {
  ExpenseCategory,
  FinancialGoal,
  GoalMovementType,
  IncomeCategory,
  PaymentMethod,
  TransactionStatus,
} from '../types/finance';
import type { CustomPaymentMethod } from '../types/performance';
import type { DailyHabit, RoutineCategoryId } from '../types/routine';

export type QuickAddSuggestion =
  | {
      kind: 'EXPENSE';
      description: string;
      amount: number;
      category: ExpenseCategory;
      paymentMethod: PaymentMethod;
      customPaymentMethodName?: string;
      status: TransactionStatus;
      isPlanned: boolean;
    }
  | {
      kind: 'INCOME';
      description: string;
      amount: number;
      category: IncomeCategory;
      paymentMethod: PaymentMethod;
      customPaymentMethodName?: string;
      status: TransactionStatus;
      isPlanned: boolean;
    }
  | {
      kind: 'GOAL_MOVEMENT';
      goalId: string;
      goalName: string;
      movementType: GoalMovementType;
      amount: number;
      description: string;
      paymentMethod: PaymentMethod;
      customPaymentMethodName?: string;
    }
  | {
      kind: 'ROUTINE_TASK';
      title: string;
      category: RoutineCategoryId;
      matchedHabitId?: string;
    };

const PAYMENT_KEYWORDS: { pattern: RegExp; method: PaymentMethod }[] = [
  { pattern: /\bvr\b/i, method: 'VR' },
  { pattern: /\bvt\b/i, method: 'VT' },
  { pattern: /\bpix\b/i, method: 'Pix' },
  { pattern: /\bcr[eé]dito\b/i, method: 'Crédito' },
  { pattern: /\bd[eé]bito\b/i, method: 'Débito' },
  { pattern: /\bboleto\b/i, method: 'Boleto' },
  { pattern: /\bcofrinho\b/i, method: 'Cofrinho' },
];

const EXPENSE_CATEGORY_KEYWORDS: { pattern: RegExp; category: ExpenseCategory }[] = [
  { pattern: /\b(reserva|reserve|metas?|aporte|deposit)\b/i, category: 'Reserva / Metas' },
  { pattern: /(almo[cç]o|lunch|jantar|dinner|caf[eé]|coffee|mercado|lanche|comida|restaurante)/i, category: 'Alimentação' },
  { pattern: /(whey|creatina|suplemento|vitamina)/i, category: 'Suplementos' },
  { pattern: /(uber|99|metr[oô]|[oô]nibus|combust[ií]vel|gasolina|transporte|cnh)/i, category: 'Transporte' },
  { pattern: /(academia|gym|workout|karat[eê]|treino|m[eé]dico|dentista|farm[aá]cia|exame)/i, category: 'Saúde e Academia' },
  { pattern: /(byu|alura|curso|livro|faculdade|estudo)/i, category: 'Educação' },
  { pattern: /(icloud|netflix|spotify|assinatura|celular|internet)/i, category: 'Assinaturas' },
  { pattern: /(d[ií]zimo|jejum|oferta)/i, category: 'Dízimo e Ofertas' },
  { pattern: /(cinema|lazer|viagem|passeio|jogo)/i, category: 'Lazer' },
  { pattern: /(cart[aã]o|fatura)/i, category: 'Cartão de Crédito' },
  { pattern: /(aluguel|luz|[aá]gua|condom[ií]nio|energia)/i, category: 'Moradia' },
];

const ROUTINE_CATEGORY_KEYWORDS: { pattern: RegExp; category: RoutineCategoryId }[] = [
  { pattern: /(ler|read|leitura|estudar|study|alura|byu|curso|aula|ingl[eê]s|c[oó]digo)/i, category: 'ESTUDOS' },
  { pattern: /(treino|gym|workout|academia|karat[eê]|correr|caminhar|[aá]gua|dormir|sono)/i, category: 'TREINO_SAUDE' },
  { pattern: /(ora[cç][aã]o|escritura|igreja|jejum|templo)/i, category: 'ESPIRITUAL' },
  { pattern: /(revisar|planejar|finan[cç]as|or[cç]amento)/i, category: 'PLANEJAMENTO' },
  { pattern: /(mercado|marmita|limpar|organizar|casa)/i, category: 'ROTINA_CASA' },
];

const AMOUNT_RE =
  /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i;
const AMOUNT_GLOBAL_RE =
  /(?:r\$\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;
const TRAILING_PREPOSITION_RE = /(?:^|\s+)(?:por|no|de|com|em)\s*$/i;

function extractAmount(text: string): number | null {
  const match = text.match(AMOUNT_RE);
  if (!match) return null;
  const raw = match[1];
  const normalized = /\d{1,3}(?:\.\d{3})+/.test(raw)
    ? raw.replace(/\./g, '').replace(',', '.')
    : raw.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectPaymentMethod(
  text: string,
  fallback: PaymentMethod,
  customMethods: CustomPaymentMethod[] = [],
): { method: PaymentMethod; customName?: string } {
  const sortedCustom = [...customMethods]
    .filter((c) => c.name.trim().length >= 2)
    .sort((a, b) => b.name.length - a.name.length);
  for (const custom of sortedCustom) {
    const re = new RegExp(`\\b${escapeRegex(custom.name.trim())}\\b`, 'i');
    if (re.test(text)) {
      return { method: custom.category, customName: custom.name.trim() };
    }
  }
  for (const entry of PAYMENT_KEYWORDS) {
    if (entry.pattern.test(text)) {
      return { method: entry.method };
    }
  }
  return { method: fallback };
}

function detectStatus(text: string): TransactionStatus {
  if (/\b(pendente|a\s+pagar|em\s+aberto)\b/i.test(text)) {
    return 'PENDENTE';
  }
  if (/\b(pag[oa]|recebid[oa])\b/i.test(text)) {
    return 'PAGO';
  }
  return 'PAGO';
}

function cleanDescriptionSegment(segment: string): string {
  let cleaned = segment
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:\-–—/]+|[\s,;:\-–—/]+$/g, '')
    .trim();

  while (TRAILING_PREPOSITION_RE.test(cleaned)) {
    cleaned = cleaned
      .replace(TRAILING_PREPOSITION_RE, '')
      .replace(/[\s,;:\-–—/]+$/g, '')
      .trim();
  }

  return cleaned;
}

function stripTokens(text: string, customMethodName?: string): string {
  let working = text;
  if (customMethodName) {
    working = working.replace(
      new RegExp(`\\b${escapeRegex(customMethodName)}\\b`, 'gi'),
      '',
    );
  }
  const withoutTokens = working
    .replace(AMOUNT_GLOBAL_RE, '')
    .replace(/\b(a\s+pagar|em\s+aberto)\b/gi, '')
    .replace(/\b(pendente|pag[oa]|recebid[oa])\b/gi, '')
    .replace(
      /\b(vr|vt|pix|cr[eé]dito|d[eé]bito|boleto|cofrinho|aporte|resgate|recebi|entrada|freela)\b/gi,
      '',
    );

  const segments = withoutTokens
    .split(',')
    .map(cleanDescriptionSegment)
    .filter(Boolean);

  return cleanDescriptionSegment(segments.join(', '));
}

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLocaleUpperCase('pt-BR') + trimmed.slice(1);
}

/**
 * Interpreta expressões rápidas do dia a dia (ex: "Almoço 35 VR",
 * "Aporte 500 reserva", "Ler 20min") e sugere a ação estruturada.
 */
export function parseQuickAddInput(
  rawInput: string,
  goals: FinancialGoal[],
  habits: DailyHabit[] = [],
  customPaymentMethods: CustomPaymentMethod[] = [],
): QuickAddSuggestion | null {
  const input = rawInput.trim();
  if (!input) return null;

  const lower = input.toLowerCase();
  const amount = extractAmount(input);

  // 1. Movimentação em Meta (aporte / resgate)
  if (/\b(aporte|aportar|deposit|guardar|reservar|resgate|resgatar)\b/i.test(lower) && amount !== null) {
    const isWithdraw = /\b(resgate|resgatar)\b/i.test(lower);
    const movementType: GoalMovementType = isWithdraw ? 'RESGATE' : 'APORTE';

    const matchedGoal =
      goals.find((g) => {
        const words = g.name.toLowerCase().split(/\s+/);
        return words.some((w) => w.length >= 3 && lower.includes(w));
      }) ?? goals[0];

    if (matchedGoal) {
      const detectedPm = detectPaymentMethod(
        input,
        isWithdraw ? 'Pix' : 'Cofrinho',
        customPaymentMethods,
      );
      return {
        kind: 'GOAL_MOVEMENT',
        goalId: matchedGoal.id,
        goalName: matchedGoal.name,
        movementType,
        amount,
        description: `${isWithdraw ? 'Resgate' : 'Aporte'} rápido: ${matchedGoal.name}`,
        paymentMethod: detectedPm.method,
        ...(detectedPm.customName ? { customPaymentMethodName: detectedPm.customName } : {}),
      };
    }
  }

  // 2. Entrada financeira explícita
  if (/\b(recebi|entrada|sal[aá]rio|freela|freelance|reembolso)\b/i.test(lower) && amount !== null) {
    let category: IncomeCategory = 'Outros';
    if (/sal[aá]rio/i.test(lower)) category = 'Salário';
    else if (/freela/i.test(lower)) category = 'Freelance';
    else if (/reembolso/i.test(lower)) category = 'Reembolso';

    const detectedPm = detectPaymentMethod(input, 'Pix', customPaymentMethods);
    const cleanDesc = stripTokens(input, detectedPm.customName) || category;
    return {
      kind: 'INCOME',
      description: capitalizeFirst(cleanDesc),
      amount,
      category,
      paymentMethod: detectedPm.method,
      ...(detectedPm.customName ? { customPaymentMethodName: detectedPm.customName } : {}),
      status: detectStatus(input),
      isPlanned: false,
    };
  }

  // 3. Se tem valor numérico e não é duração ("20min", "30m", "1h"), trata como Saída
  const isDurationOnly = /\b\d+\s*(min|m|h|horas?)\b/i.test(lower) && !/\b(r\$|vr|vt|pix|cr[eé]dito|d[eé]bito)\b/i.test(lower);

  if (amount !== null && !isDurationOnly) {
    let category: ExpenseCategory = 'Outros';
    for (const entry of EXPENSE_CATEGORY_KEYWORDS) {
      if (entry.pattern.test(lower)) {
        category = entry.category;
        break;
      }
    }

    const detectedPm = detectPaymentMethod(
      input,
      category === 'Alimentação' ? 'Débito' : 'Pix',
      customPaymentMethods,
    );
    const cleanDesc = stripTokens(input, detectedPm.customName) || category;

    return {
      kind: 'EXPENSE',
      description: capitalizeFirst(cleanDesc),
      amount,
      category,
      paymentMethod: detectedPm.method,
      ...(detectedPm.customName ? { customPaymentMethodName: detectedPm.customName } : {}),
      status: detectStatus(input),
      isPlanned: false,
    };
  }

  // 4. Tarefa ou Hábito de Rotina
  let routineCat: RoutineCategoryId = 'ESTUDOS';
  for (const entry of ROUTINE_CATEGORY_KEYWORDS) {
    if (entry.pattern.test(lower)) {
      routineCat = entry.category;
      break;
    }
  }

  const matchedHabit = habits.find((h) =>
    h.title
      .toLowerCase()
      .split(/\s+/)
      .some((w) => w.length >= 4 && lower.includes(w)),
  );

  return {
    kind: 'ROUTINE_TASK',
    title: capitalizeFirst(input),
    category: routineCat,
    matchedHabitId: matchedHabit?.id,
  };
}
