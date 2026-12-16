import type {
  ExpenseCategory,
  FinancialGoal,
  GoalMovementType,
  IncomeCategory,
  PaymentMethod,
} from '../types/finance';
import type { DailyHabit, RoutineCategoryId } from '../types/routine';

export type QuickAddSuggestion =
  | {
      kind: 'EXPENSE';
      description: string;
      amount: number;
      category: ExpenseCategory;
      paymentMethod: PaymentMethod;
      isPlanned: boolean;
    }
  | {
      kind: 'INCOME';
      description: string;
      amount: number;
      category: IncomeCategory;
      paymentMethod: PaymentMethod;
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
  { pattern: /(almo[cç]o|jantar|caf[eé]|mercado|lanche|comida|restaurante)/i, category: 'Alimentação' },
  { pattern: /(whey|creatina|suplemento|vitamina)/i, category: 'Suplementos' },
  { pattern: /(uber|99|metr[oô]|[oô]nibus|combust[ií]vel|gasolina|transporte|cnh)/i, category: 'Transporte' },
  { pattern: /(academia|karat[eê]|treino|m[eé]dico|dentista|farm[aá]cia|exame)/i, category: 'Saúde e Academia' },
  { pattern: /(byu|alura|curso|livro|faculdade|estudo)/i, category: 'Educação' },
  { pattern: /(icloud|netflix|spotify|assinatura|celular|internet)/i, category: 'Assinaturas' },
  { pattern: /(d[ií]zimo|jejum|oferta)/i, category: 'Dízimo e Ofertas' },
  { pattern: /(cinema|lazer|viagem|passeio|jogo)/i, category: 'Lazer' },
  { pattern: /(cart[aã]o|fatura)/i, category: 'Cartão de Crédito' },
  { pattern: /(aluguel|luz|[aá]gua|condom[ií]nio|energia)/i, category: 'Moradia' },
];

const ROUTINE_CATEGORY_KEYWORDS: { pattern: RegExp; category: RoutineCategoryId }[] = [
  { pattern: /(ler|leitura|estudar|alura|byu|curso|aula|ingl[eê]s|c[oó]digo)/i, category: 'ESTUDOS' },
  { pattern: /(treino|academia|karat[eê]|correr|caminhar|[aá]gua|dormir|sono)/i, category: 'TREINO_SAUDE' },
  { pattern: /(ora[cç][aã]o|escritura|igreja|jejum|templo)/i, category: 'ESPIRITUAL' },
  { pattern: /(revisar|planejar|finan[cç]as|or[cç]amento)/i, category: 'PLANEJAMENTO' },
  { pattern: /(mercado|marmita|limpar|organizar|casa)/i, category: 'ROTINA_CASA' },
];

function extractAmount(text: string): number | null {
  const match = text.match(/(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i);
  if (!match) return null;
  const parsed = Number(match[1].replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function detectPaymentMethod(text: string, fallback: PaymentMethod): PaymentMethod {
  for (const entry of PAYMENT_KEYWORDS) {
    if (entry.pattern.test(text)) {
      return entry.method;
    }
  }
  return fallback;
}

function stripTokens(text: string): string {
  return text
    .replace(/(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, '')
    .replace(/\b(vr|vt|pix|cr[eé]dito|d[eé]bito|boleto|cofrinho|aporte|resgate|recebi|entrada|freela)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Interpreta expressões rápidas do dia a dia (ex: "almoço 35 vr",
 * "aporte 500 reserva", "ler 20min") e sugere a ação estruturada.
 */
export function parseQuickAddInput(
  rawInput: string,
  goals: FinancialGoal[],
  habits: DailyHabit[] = [],
): QuickAddSuggestion | null {
  const input = rawInput.trim();
  if (!input) return null;

  const lower = input.toLowerCase();
  const amount = extractAmount(input);

  // 1. Movimentação em Meta (aporte / resgate)
  if (/\b(aporte|aportar|guardar|reservar|resgate|resgatar)\b/i.test(lower) && amount !== null) {
    const isWithdraw = /\b(resgate|resgatar)\b/i.test(lower);
    const movementType: GoalMovementType = isWithdraw ? 'RESGATE' : 'APORTE';

    const matchedGoal =
      goals.find((g) => {
        const words = g.name.toLowerCase().split(/\s+/);
        return words.some((w) => w.length >= 3 && lower.includes(w));
      }) ?? goals[0];

    if (matchedGoal) {
      return {
        kind: 'GOAL_MOVEMENT',
        goalId: matchedGoal.id,
        goalName: matchedGoal.name,
        movementType,
        amount,
        description: `${isWithdraw ? 'Resgate' : 'Aporte'} rápido: ${matchedGoal.name}`,
        paymentMethod: detectPaymentMethod(input, isWithdraw ? 'Pix' : 'Cofrinho'),
      };
    }
  }

  // 2. Entrada financeira explícita
  if (/\b(recebi|entrada|sal[aá]rio|freela|freelance|reembolso)\b/i.test(lower) && amount !== null) {
    let category: IncomeCategory = 'Outros';
    if (/sal[aá]rio/i.test(lower)) category = 'Salário';
    else if (/freela/i.test(lower)) category = 'Freelance';
    else if (/reembolso/i.test(lower)) category = 'Reembolso';

    const cleanDesc = stripTokens(input) || category;
    return {
      kind: 'INCOME',
      description: cleanDesc.charAt(0).toUpperCase() + cleanDesc.slice(1),
      amount,
      category,
      paymentMethod: detectPaymentMethod(input, 'Pix'),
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

    const paymentMethod = detectPaymentMethod(
      input,
      category === 'Alimentação' ? 'Débito' : 'Pix',
    );
    const cleanDesc = stripTokens(input) || category;

    return {
      kind: 'EXPENSE',
      description: cleanDesc.charAt(0).toUpperCase() + cleanDesc.slice(1),
      amount,
      category,
      paymentMethod,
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
    title: input.charAt(0).toUpperCase() + input.slice(1),
    category: routineCat,
    matchedHabitId: matchedHabit?.id,
  };
}
