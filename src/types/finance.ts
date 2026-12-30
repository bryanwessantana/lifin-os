export type MonthNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type MonthString =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12';

export type MonthKey = `${number}-${MonthString}`;

export type PaymentMethod =
  | 'Pix'
  | 'Boleto'
  | 'Débito'
  | 'Crédito'
  | 'VR'
  | 'VT'
  | 'Cofrinho';

export type TransactionStatus = 'PAGO' | 'PENDENTE';

export type IncomeCategory =
  | 'Salário'
  | 'Benefício'
  | '13º Salário'
  | 'Freelance'
  | 'Reembolso'
  | 'Rendimentos'
  | 'Outros'
  | (string & {});

export type ExpenseCategory =
  | 'Dízimo e Ofertas'
  | 'Educação'
  | 'Assinaturas'
  | 'Saúde e Academia'
  | 'Alimentação'
  | 'Suplementos'
  | 'Transporte'
  | 'Moradia'
  | 'Cartão de Crédito'
  | 'Lazer'
  | 'Reserva / Metas'
  | 'Imprevistos'
  | 'Outros'
  | (string & {});

export interface IncomeItem {
  id: string;
  monthKey: MonthKey;
  description: string;
  category: IncomeCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  isPlanned: boolean;
  notes?: string;
}

export interface ExpenseInstallment {
  current: number;
  total: number;
}

export interface ExpenseItem {
  id: string;
  monthKey: MonthKey;
  description: string;
  category: ExpenseCategory;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  isPlanned: boolean;
  isFixed: boolean;
  fixedBillId?: string;
  goalId?: string;
  goalMovementId?: string;
  installment?: ExpenseInstallment;
  notes?: string;
}

export interface FixedBill {
  id: string;
  name: string;
  category: ExpenseCategory;
  defaultAmount: number;
  dueDay: number;
  paymentMethod: PaymentMethod;
  isActive: boolean;
  notes?: string;
}

export type GoalMovementType = 'APORTE' | 'RESGATE' | 'PAGAMENTO';

export type GoalCategory =
  | 'Segurança'
  | 'Educação'
  | 'Patrimônio'
  | 'Viagem'
  | 'Mobilidade'
  | 'Lazer'
  | 'Missão / Propósito'
  | (string & {});

export type GoalPriority = 'ALTA' | 'MEDIA' | 'BAIXA';

export interface GoalMovement {
  id: string;
  goalId: string;
  monthKey: MonthKey;
  date: string; // YYYY-MM-DD
  type: GoalMovementType;
  amount: number; // Valor positivo; o tipo define se soma (APORTE) ou subtrai (RESGATE/PAGAMENTO)
  description: string;
  paymentMethod?: PaymentMethod;
}

export interface FinancialGoal {
  id: string;
  name: string;
  category: GoalCategory;
  targetAmount: number;
  initialBalance: number;
  deadlineMonth?: MonthKey;
  priority: GoalPriority;
  color: string;
  notes?: string;
  movements: GoalMovement[];
}

export interface MonthlyFinanceRecord {
  monthKey: MonthKey;
  year: number;
  month: MonthNumber;
  label: string;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  notes?: string;
  /** Mês aberto explicitamente via "Planejar mês" (pode estar sem lançamentos). */
  planned?: boolean;
}

export interface FinanceYearData {
  year: number;
  fixedBills: FixedBill[];
  months: Record<MonthKey, MonthlyFinanceRecord>;
  goals: FinancialGoal[];
}
