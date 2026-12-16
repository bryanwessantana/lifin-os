import {
  ExpenseItem,
  FinanceYearData,
  FinancialGoal,
  FixedBill,
  IncomeItem,
  MonthKey,
  MonthlyFinanceRecord,
  MonthNumber,
  MonthString,
} from '@/types/finance';

const MONTH_NAMES: Record<MonthString, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

const MONTH_STRINGS: readonly MonthString[] = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
];

export const fixedBills2026: FixedBill[] = [
  {
    id: 'fb-dizimo',
    name: 'Dízimo (10%)',
    category: 'Dízimo e Ofertas',
    defaultAmount: 420,
    dueDay: 5,
    paymentMethod: 'Pix',
    isActive: true,
    notes: '10% sobre salário líquido/bruto base',
  },
  {
    id: 'fb-jejum',
    name: 'Oferta de Jejum',
    category: 'Dízimo e Ofertas',
    defaultAmount: 60,
    dueDay: 7,
    paymentMethod: 'Pix',
    isActive: true,
  },
  {
    id: 'fb-byu',
    name: 'BYU-Pathway Worldwide',
    category: 'Educação',
    defaultAmount: 310,
    dueDay: 10,
    paymentMethod: 'Crédito',
    isActive: true,
    notes: 'Mensalidade convertida (estimativa BRL)',
  },
  {
    id: 'fb-alura',
    name: 'Alura (Plano Anual/Mensal)',
    category: 'Educação',
    defaultAmount: 119.9,
    dueDay: 12,
    paymentMethod: 'Crédito',
    isActive: true,
  },
  {
    id: 'fb-icloud',
    name: 'iCloud+ 200GB',
    category: 'Assinaturas',
    defaultAmount: 14.9,
    dueDay: 15,
    paymentMethod: 'Crédito',
    isActive: true,
  },
  {
    id: 'fb-academia',
    name: 'Academia (Plano Black)',
    category: 'Saúde e Academia',
    defaultAmount: 139.9,
    dueDay: 8,
    paymentMethod: 'Débito',
    isActive: true,
  },
  {
    id: 'fb-karate',
    name: 'Dojô Karatê',
    category: 'Saúde e Academia',
    defaultAmount: 180,
    dueDay: 10,
    paymentMethod: 'Pix',
    isActive: true,
  },
  {
    id: 'fb-celular',
    name: 'Plano Celular',
    category: 'Assinaturas',
    defaultAmount: 59.9,
    dueDay: 20,
    paymentMethod: 'Boleto',
    isActive: true,
  },
];

function buildBaseIncomes(monthKey: MonthKey, monthNum: MonthNumber): IncomeItem[] {
  const isPaid = monthNum <= 11; // Dezembro ainda com itens pendentes/em curso
  const base: IncomeItem[] = [
    {
      id: `inc-${monthKey}-sal`,
      monthKey,
      description: 'Salário Mensal',
      category: 'Salário',
      amount: 4200,
      date: `${monthKey}-05`,
      paymentMethod: 'Pix',
      status: isPaid ? 'PAGO' : 'PAGO',
      isPlanned: true,
    },
    {
      id: `inc-${monthKey}-vr`,
      monthKey,
      description: 'Vale Refeição (VR)',
      category: 'Benefício',
      amount: 780,
      date: `${monthKey}-01`,
      paymentMethod: 'VR',
      status: 'PAGO',
      isPlanned: true,
    },
    {
      id: `inc-${monthKey}-vt`,
      monthKey,
      description: 'Vale Transporte (VT)',
      category: 'Benefício',
      amount: 264,
      date: `${monthKey}-01`,
      paymentMethod: 'VT',
      status: 'PAGO',
      isPlanned: true,
    },
  ];

  // Freelances pontuais
  if (monthNum === 2 || monthNum === 5 || monthNum === 9) {
    base.push({
      id: `inc-${monthKey}-freela`,
      monthKey,
      description:
        monthNum === 2
          ? 'Landing Page Institucional (Freela)'
          : monthNum === 5
            ? 'Consultoria UI/UX Next.js'
            : 'Sistema de Agendamento (Freela)',
      category: 'Freelance',
      amount: monthNum === 9 ? 1400 : 950,
      date: `${monthKey}-18`,
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: false,
    });
  }

  // 13º Salário (Novembro 1ª parcela, Dezembro 2ª parcela)
  if (monthNum === 11) {
    base.push({
      id: `inc-${monthKey}-13-1`,
      monthKey,
      description: '13º Salário (1ª Parcela)',
      category: '13º Salário',
      amount: 2100,
      date: `${monthKey}-28`,
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: true,
    });
  }

  if (monthNum === 12) {
    base.push({
      id: `inc-${monthKey}-13-2`,
      monthKey,
      description: '13º Salário (2ª Parcela)',
      category: '13º Salário',
      amount: 1780,
      date: `${monthKey}-18`,
      paymentMethod: 'Pix',
      status: 'PENDENTE',
      isPlanned: true,
    });
  }

  return base;
}

function buildBaseExpenses(monthKey: MonthKey, monthNum: MonthNumber): ExpenseItem[] {
  const isDecember = monthNum === 12;

  const fixed: ExpenseItem[] = fixedBills2026.map((bill) => {
    const dayStr = String(bill.dueDay).padStart(2, '0');
    const dueDate = `${monthKey}-${dayStr}`;
    const isPending = isDecember && bill.dueDay >= 10;

    return {
      id: `exp-${monthKey}-${bill.id}`,
      monthKey,
      description: bill.name,
      category: bill.category,
      amount: bill.defaultAmount,
      dueDate,
      paidDate: isPending ? undefined : dueDate,
      paymentMethod: bill.paymentMethod,
      status: isPending ? 'PENDENTE' : 'PAGO',
      isPlanned: true,
      isFixed: true,
      fixedBillId: bill.id,
    };
  });

  const variable: ExpenseItem[] = [
    {
      id: `exp-${monthKey}-alim`,
      monthKey,
      description: 'Alimentação & Mercado',
      category: 'Alimentação',
      amount: 760,
      dueDate: `${monthKey}-15`,
      paidDate: isDecember ? undefined : `${monthKey}-15`,
      paymentMethod: 'VR',
      status: isDecember ? 'PENDENTE' : 'PAGO',
      isPlanned: true,
      isFixed: false,
    },
    {
      id: `exp-${monthKey}-supl`,
      monthKey,
      description: 'Suplementos (Whey + Creatina)',
      category: 'Suplementos',
      amount: 210,
      dueDate: `${monthKey}-14`,
      paidDate: isDecember ? undefined : `${monthKey}-14`,
      paymentMethod: 'Crédito',
      status: isDecember ? 'PENDENTE' : 'PAGO',
      isPlanned: true,
      isFixed: false,
    },
    {
      id: `exp-${monthKey}-transp`,
      monthKey,
      description: 'Transporte / Mobilidade (VT + Uber)',
      category: 'Transporte',
      amount: 310,
      dueDate: `${monthKey}-22`,
      paidDate: isDecember ? undefined : `${monthKey}-22`,
      paymentMethod: 'VT',
      status: isDecember ? 'PENDENTE' : 'PAGO',
      isPlanned: true,
      isFixed: false,
    },
    {
      id: `exp-${monthKey}-cartao`,
      monthKey,
      description: 'Cartão de Crédito (Compras Gerais / Lazer)',
      category: 'Cartão de Crédito',
      amount: monthNum % 2 === 0 ? 640 : 520,
      dueDate: `${monthKey}-25`,
      paidDate: isDecember ? undefined : `${monthKey}-25`,
      paymentMethod: 'Crédito',
      status: isDecember ? 'PENDENTE' : 'PAGO',
      isPlanned: true,
      isFixed: false,
    },
    {
      id: `exp-${monthKey}-aporte-res`,
      monthKey,
      description: 'Aporte Reserva de Emergência',
      category: 'Reserva / Metas',
      amount: 600,
      dueDate: `${monthKey}-06`,
      paidDate: `${monthKey}-06`,
      paymentMethod: 'Cofrinho',
      status: 'PAGO',
      isPlanned: true,
      isFixed: false,
      goalId: 'goal-reserva',
      goalMovementId: `mov-res-base-${monthKey}`,
    },
  ];

  // Meses com gasto alto pontual (não planejado ou extraordinário)
  if (monthNum === 3) {
    variable.push({
      id: `exp-${monthKey}-imprevisto-saude`,
      monthKey,
      description: 'Tratamento Odontológico + Exames',
      category: 'Imprevistos',
      amount: 1850,
      dueDate: `${monthKey}-19`,
      paidDate: `${monthKey}-19`,
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: false,
      isFixed: false,
      notes: 'Gasto alto pontual coberto parcialmente por resgate da reserva',
    });
  }

  if (monthNum === 7) {
    variable.push({
      id: `exp-${monthKey}-cnh-taxa`,
      monthKey,
      description: 'Taxas Autoescola / CNH + Exame Médico',
      category: 'Transporte',
      amount: 1620,
      dueDate: `${monthKey}-16`,
      paidDate: `${monthKey}-16`,
      paymentMethod: 'Débito',
      status: 'PAGO',
      isPlanned: true,
      isFixed: false,
      notes: 'Pago com saldo acumulado da meta CNH/Carro',
    });
  }

  if (monthNum === 10) {
    variable.push({
      id: `exp-${monthKey}-setup`,
      monthKey,
      description: 'Upgrade Monitor + SSD Trabalho',
      category: 'Outros',
      amount: 1980,
      dueDate: `${monthKey}-21`,
      paidDate: `${monthKey}-21`,
      paymentMethod: 'Crédito',
      status: 'PAGO',
      isPlanned: false,
      isFixed: false,
      installment: { current: 1, total: 1 },
      notes: 'Investimento pontual em equipamento de trabalho',
    });
  }

  return [...fixed, ...variable];
}

function buildMonths2026(): Record<MonthKey, MonthlyFinanceRecord> {
  const records = {} as Record<MonthKey, MonthlyFinanceRecord>;

  MONTH_STRINGS.forEach((mStr, index) => {
    const monthNum = (index + 1) as MonthNumber;
    const monthKey: MonthKey = `2026-${mStr}`;

    records[monthKey] = {
      monthKey,
      year: 2026,
      month: monthNum,
      label: `${MONTH_NAMES[mStr]} 2026`,
      incomes: buildBaseIncomes(monthKey, monthNum),
      expenses: buildBaseExpenses(monthKey, monthNum),
    };
  });

  return records;
}

export const goals2026: FinancialGoal[] = [
  {
    id: 'goal-reserva',
    name: 'Reserva de Emergência',
    category: 'Segurança',
    targetAmount: 15000,
    initialBalance: 4200,
    deadlineMonth: '2026-12',
    priority: 'ALTA',
    color: '#10b981',
    notes: 'Meta de 6 meses de custo fixo essencial',
    movements: [
      ...MONTH_STRINGS.map((mStr) => ({
        id: `mov-res-base-2026-${mStr}`,
        goalId: 'goal-reserva',
        monthKey: `2026-${mStr}` as MonthKey,
        date: `2026-${mStr}-06`,
        type: 'APORTE' as const,
        amount: 600,
        description: `Aporte mensal ${MONTH_NAMES[mStr]}`,
        paymentMethod: 'Cofrinho' as const,
      })),
      {
        id: 'mov-res-02-extra',
        goalId: 'goal-reserva',
        monthKey: '2026-02',
        date: '2026-02-06',
        type: 'APORTE',
        amount: 250,
        description: 'Reforço Fevereiro (freela)',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-res-03b',
        goalId: 'goal-reserva',
        monthKey: '2026-03',
        date: '2026-03-19',
        type: 'RESGATE',
        amount: 1100,
        description: 'Resgate parcial para cobrir tratamento odontológico',
        paymentMethod: 'Pix',
      },
      {
        id: 'mov-res-05-extra',
        goalId: 'goal-reserva',
        monthKey: '2026-05',
        date: '2026-05-06',
        type: 'APORTE',
        amount: 400,
        description: 'Reposição pós-resgate + freela',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-res-11',
        goalId: 'goal-reserva',
        monthKey: '2026-11',
        date: '2026-11-28',
        type: 'APORTE',
        amount: 1500,
        description: 'Aporte 1ª parcela 13º',
        paymentMethod: 'Cofrinho',
      },
    ],
  },
  {
    id: 'goal-cumorah',
    name: 'Projeto Cumorah',
    category: 'Missão / Propósito',
    targetAmount: 6000,
    initialBalance: 1200,
    deadlineMonth: '2026-12',
    priority: 'ALTA',
    color: '#6366f1',
    notes: 'Fundo dedicado a propósito, viagens e projetos comunitários',
    movements: [
      {
        id: 'mov-cum-01',
        goalId: 'goal-cumorah',
        monthKey: '2026-01',
        date: '2026-01-10',
        type: 'APORTE',
        amount: 350,
        description: 'Aporte Janeiro',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-cum-04',
        goalId: 'goal-cumorah',
        monthKey: '2026-04',
        date: '2026-04-10',
        type: 'APORTE',
        amount: 450,
        description: 'Aporte Abril',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-cum-06',
        goalId: 'goal-cumorah',
        monthKey: '2026-06',
        date: '2026-06-10',
        type: 'APORTE',
        amount: 500,
        description: 'Aporte Junho',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-cum-09',
        goalId: 'goal-cumorah',
        monthKey: '2026-09',
        date: '2026-09-20',
        type: 'APORTE',
        amount: 800,
        description: 'Aporte Setembro (freela)',
        paymentMethod: 'Pix',
      },
    ],
  },
  {
    id: 'goal-cnh-carro',
    name: 'CNH & Fundo Carro',
    category: 'Mobilidade',
    targetAmount: 8000,
    initialBalance: 1800,
    deadlineMonth: '2026-12',
    priority: 'MEDIA',
    color: '#f59e0b',
    notes: 'Habilitação e entrada inicial de veículo',
    movements: [
      {
        id: 'mov-cnh-02',
        goalId: 'goal-cnh-carro',
        monthKey: '2026-02',
        date: '2026-02-15',
        type: 'APORTE',
        amount: 500,
        description: 'Aporte Fevereiro',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-cnh-05',
        goalId: 'goal-cnh-carro',
        monthKey: '2026-05',
        date: '2026-05-15',
        type: 'APORTE',
        amount: 600,
        description: 'Aporte Maio',
        paymentMethod: 'Cofrinho',
      },
      {
        id: 'mov-cnh-07',
        goalId: 'goal-cnh-carro',
        monthKey: '2026-07',
        date: '2026-07-16',
        type: 'PAGAMENTO',
        amount: 1620,
        description: 'Pagamento direto das taxas de autoescola e exame',
        paymentMethod: 'Débito',
      },
      {
        id: 'mov-cnh-11',
        goalId: 'goal-cnh-carro',
        monthKey: '2026-11',
        date: '2026-11-29',
        type: 'APORTE',
        amount: 1000,
        description: 'Reforço fundo carro com 13º',
        paymentMethod: 'Cofrinho',
      },
    ],
  },
];

export const finance2026Mock: FinanceYearData = {
  year: 2026,
  fixedBills: fixedBills2026,
  months: buildMonths2026(),
  goals: goals2026,
};
