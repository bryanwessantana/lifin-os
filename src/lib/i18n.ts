export type AppLanguage = 'pt-BR' | 'en';

export const DEFAULT_LANGUAGE: AppLanguage = 'pt-BR';

export const I18N_DICT = {
  'pt-BR': {
    // Navegação
    'nav.workspace': 'Workspace',
    'nav.system': 'Sistema',
    'nav.overview': 'Visão Geral',
    'nav.finance': 'Financeiro',
    'nav.goals': 'Reservas & Metas',
    'nav.routine': 'Rotina',
    'nav.schedule': 'Grade Horária',
    'nav.milestones': 'Marcos & Prazos',
    'nav.workouts': 'Treinos',
    'nav.studies': 'Estudos',
    'nav.performance': 'Performance',
    'nav.assistant': 'Assistente IA',
    'nav.settings': 'Configurações',
    'nav.mobile.overview': 'Início',
    'nav.mobile.finance': 'Finanças',
    'nav.mobile.routine': 'Rotina',
    'nav.mobile.performance': 'Metas',
    'nav.mobile.assistant': 'IA',
    'nav.mobile.settings': 'Ajustes',
    'nav.switchAccount': 'Trocar conta / sessão',
    'nav.signIn': 'Entrar',
    'nav.expandSidebar': 'Expandir menu lateral',
    'nav.collapseSidebar': 'Recolher menu lateral',

    // Topbar
    'topbar.hello': 'Olá',
    'topbar.overviewSubtitle': 'Visão Geral',
    'topbar.search': 'Buscar…',
    'topbar.quick': 'Rápido',
    'topbar.themeLight': 'Tema claro',
    'topbar.themeDark': 'Tema escuro',
    'topbar.themeSystem': 'Tema do sistema',

    // Dashboard & Personalizar
    'dashboard.customizeTitle': 'Personalizar Dashboard',
    'dashboard.customizeSubtitle': 'Ative widgets e escolha o visual dos gráficos',
    'dashboard.restoreDefaultsHint': 'Restaura os widgets e a ordem padrão do painel.',
    'dashboard.recentTransactions': 'Lançamentos recentes',

    // Onboarding
    'onboarding.eyebrow': 'Primeiros passos',
    'onboarding.title': 'Comece em 3 passos',
    'onboarding.subtitle': 'Configure o essencial em menos de 1 minuto para destravar seus indicadores.',
    'onboarding.dismiss': 'Dispensar',
    'onboarding.step1.title': 'Definir Meta de Sobra mensal',
    'onboarding.step1.done': 'Meta de sobra mensal definida',
    'onboarding.step1.cta': 'Definir meta',
    'onboarding.step2.title': 'Cadastrar 1ª conta fixa ou receita',
    'onboarding.step2.done': 'Primeiro lançamento registrado',
    'onboarding.step2.cta': 'Ir para Financeiro',
    'onboarding.step3.title': 'Escolher um Template de Semana',
    'onboarding.step3.done': 'Rotina semanal configurada',
    'onboarding.step3.cta': 'Ver templates',

    // DatePicker & TimePicker
    'picker.selectDate': 'Selecionar data',
    'picker.today': 'Hoje',
    'picker.clear': 'Limpar',
    'picker.prevMonth': 'Mês anterior',
    'picker.nextMonth': 'Próximo mês',
    'picker.timeTitle': 'Horários (30 min)',
    'picker.selectTime': 'Selecionar horário',

    // Reservas & Metas
    'goals.title': 'Reservas, Investimentos e Metas',
    'goals.description':
      'Acompanhe progresso acumulado, rendimento de CDB / Caixinha e registre aportes, resgates ou pagamentos.',
    'goals.newGoal': 'Nova meta',
    'goals.cdbTitle': 'Rendimento / CDB (Caixinha)',
    'goals.cdbMonthlyNet': 'Rendimento líquido est./mês',
    'goals.otherType': 'Outro…',

    // Grade Horária
    'schedule.title': 'Grade Horária Semanal',
    'schedule.description':
      'Clique em um bloco para ver detalhes e notas, arraste para mover e puxe a borda inferior para redimensionar.',
    'schedule.newBlock': 'Novo bloco',
    'schedule.configure': 'Configurar grade',

    // Roadmap Visual
    'roadmap.title': 'Roadmap Visual até a Linha de Chegada',
    'roadmap.newStage': 'Nova etapa',
    'roadmap.createFirstStage': 'Criar primeira etapa',
    'roadmap.emptyTitle': 'Nenhuma trilha cadastrada no roadmap',
    'roadmap.emptyDescription':
      'Crie etapas, marcos e submarcos para visualizar seu caminho sinuoso até a linha de chegada.',
    'roadmap.hint':
      'Marcos pendentes pulsam em âmbar e ficam verdes ao concluir todos os submarcos.',
    'roadmap.completeAction': 'Concluir',
    'roadmap.completed': 'Concluído',
    'roadmap.finishLine': 'Linha de chegada',
    'roadmap.nextFocus': 'Próximo foco',
    'roadmap.addMilestone': 'Adicionar marco',

    // Configurações
    'settings.title': 'Configurações',
    'settings.subtitle': 'Gerencie perfil, aparência, metas, dados, assinatura, IA e integrações.',
    'settings.group.general': 'Geral',
    'settings.group.data': 'Dados',
    'settings.group.billing': 'Assinatura & Conexões',
    'settings.tab.account': 'Conta & Perfil',
    'settings.tab.appearance': 'Aparência',
    'settings.tab.rules': 'Regras & Metas',
    'settings.tab.data': 'Dados & Backup',
    'settings.tab.banks': 'Contas Bancárias',
    'settings.tab.plan': 'Plano & Recursos',
    'settings.tab.team': 'Equipe & Assentos',
    'settings.tab.ai': 'IA & Automações',
    'settings.tab.integrations': 'Integrações',

    // Configurações: seções recentes
    'settings.team.title': 'Equipe & Assentos',
    'settings.team.subtitle': 'Convide colaboradores, gerencie papéis e controle o limite de assentos do workspace Business.',
    'settings.banks.title': 'Contas Bancárias & Extratos',
    'settings.banks.subtitle': 'Importe extratos .ofx/.csv com deduplicação local ou prepare a conexão Open Finance Brasil.',
    'settings.rules.title': 'Regras, Metas & Templates',
    'settings.rules.subtitle': 'Personalize categorias, formas de pagamento, alertas de vencimento e templates.',
    'settings.data.title': 'Dados & Backup',
    'settings.data.subtitle': 'Exporte ou importe backups completos em JSON e acompanhe o armazenamento.',
    'settings.ai.title': 'Assistente de IA & Automações',
    'settings.ai.subtitle': 'Escolha entre a IA gerenciada do LiFin OS ou sua própria API key cifrada (BYOK).',
    'settings.integrations.title': 'Integrações Conectadas',
    'settings.integrations.subtitle': 'Conecte Google ou Microsoft 365 com permissões mínimas e revogáveis.',

    // Planos & Business
    'plans.personalTab': 'Pessoal (CPF)',
    'plans.businessTab': 'Business (CNPJ)',
    'plans.monthly': 'Mensal',
    'plans.annual': 'Anual -20%',
    'plans.trialBadge': '14 dias grátis · cobrança só no 15º dia',
    'plans.enterpriseCta': 'Falar com o suporte',

    // Comuns
    'common.save': 'Salvar',
    'common.cancel': 'Cancelar',
    'common.close': 'Fechar',
    'common.delete': 'Excluir',
    'common.edit': 'Editar',
    'common.restoreDefaults': 'Restaurar padrão',
    'common.switchAccount': 'Trocar conta',
    'common.signOut': 'Sair',
    'common.signIn': 'Entrar',
    'common.language': 'Idioma do sistema',
    'common.languageHint': 'Altera imediatamente os textos principais da navegação, telas e configurações.',
    'coach.module.FINANCE': 'FINANCEIRO',
    'coach.module.ROUTINE': 'ROTINA',
    'coach.module.GOALS': 'METAS',
  },
  en: {
    // Navigation
    'nav.workspace': 'Workspace',
    'nav.system': 'System',
    'nav.overview': 'Overview',
    'nav.finance': 'Finance',
    'nav.goals': 'Reserves & Goals',
    'nav.routine': 'Routine',
    'nav.schedule': 'Schedule Grid',
    'nav.milestones': 'Milestones & Deadlines',
    'nav.workouts': 'Workouts',
    'nav.studies': 'Studies',
    'nav.performance': 'Performance',
    'nav.assistant': 'AI Assistant',
    'nav.settings': 'Settings',
    'nav.mobile.overview': 'Home',
    'nav.mobile.finance': 'Finance',
    'nav.mobile.routine': 'Routine',
    'nav.mobile.performance': 'Goals',
    'nav.mobile.assistant': 'AI',
    'nav.mobile.settings': 'Settings',
    'nav.switchAccount': 'Switch account / session',
    'nav.signIn': 'Sign in',
    'nav.expandSidebar': 'Expand sidebar',
    'nav.collapseSidebar': 'Collapse sidebar',

    // Topbar
    'topbar.hello': 'Hello',
    'topbar.overviewSubtitle': 'Overview',
    'topbar.search': 'Search…',
    'topbar.quick': 'Quick add',
    'topbar.themeLight': 'Light theme',
    'topbar.themeDark': 'Dark theme',
    'topbar.themeSystem': 'System theme',

    // Dashboard & Customize
    'dashboard.customizeTitle': 'Customize Dashboard',
    'dashboard.customizeSubtitle': 'Toggle widgets and pick your preferred chart styles',
    'dashboard.restoreDefaultsHint': 'Restores the default widgets and layout order.',
    'dashboard.recentTransactions': 'Recent transactions',

    // Onboarding
    'onboarding.eyebrow': 'Getting started',
    'onboarding.title': 'Get started in 3 steps',
    'onboarding.subtitle': 'Set up the essentials in under a minute to unlock your insights.',
    'onboarding.dismiss': 'Dismiss',
    'onboarding.step1.title': 'Set a monthly savings goal',
    'onboarding.step1.done': 'Monthly savings goal set',
    'onboarding.step1.cta': 'Set goal',
    'onboarding.step2.title': 'Add your 1st fixed bill or income',
    'onboarding.step2.done': 'First transaction added',
    'onboarding.step2.cta': 'Go to Finance',
    'onboarding.step3.title': 'Pick a Weekly Template',
    'onboarding.step3.done': 'Weekly routine configured',
    'onboarding.step3.cta': 'Browse templates',

    // DatePicker & TimePicker
    'picker.selectDate': 'Select date',
    'picker.today': 'Today',
    'picker.clear': 'Clear',
    'picker.prevMonth': 'Previous month',
    'picker.nextMonth': 'Next month',
    'picker.timeTitle': 'Time slots (30 min)',
    'picker.selectTime': 'Select time',

    // Reserves & Goals
    'goals.title': 'Reserves, Investments & Goals',
    'goals.description':
      'Track accumulated progress, CDB / savings yield, and log deposits, withdrawals, or payments.',
    'goals.newGoal': 'New goal',
    'goals.cdbTitle': 'Yield / CDB (Savings)',
    'goals.cdbMonthlyNet': 'Est. net monthly yield',
    'goals.otherType': 'Other…',

    // Schedule Grid
    'schedule.title': 'Weekly Schedule Grid',
    'schedule.description':
      'Click a block for full details and notes, drag to move, and pull the bottom edge to resize.',
    'schedule.newBlock': 'New block',
    'schedule.configure': 'Configure grid',

    // Visual Roadmap
    'roadmap.title': 'Visual Roadmap to the Finish Line',
    'roadmap.newStage': 'New stage',
    'roadmap.createFirstStage': 'Create first stage',
    'roadmap.emptyTitle': 'No roadmap stages yet',
    'roadmap.emptyDescription':
      'Create stages, milestones, and sub-steps to visualize your winding trail to the finish line.',
    'roadmap.hint':
      'Pending milestones pulse in amber and turn green once all sub-steps are complete.',
    'roadmap.completeAction': 'Complete',
    'roadmap.completed': 'Completed',
    'roadmap.finishLine': 'Finish line',
    'roadmap.nextFocus': 'Up next',
    'roadmap.addMilestone': 'Add milestone',

    // Settings
    'settings.title': 'Settings',
    'settings.subtitle': 'Manage profile, appearance, rules, data, plan, AI, and integrations.',
    'settings.group.general': 'General',
    'settings.group.data': 'Data',
    'settings.group.billing': 'Billing & Connections',
    'settings.tab.account': 'Account & Profile',
    'settings.tab.appearance': 'Appearance',
    'settings.tab.rules': 'Rules & Goals',
    'settings.tab.data': 'Data & Backup',
    'settings.tab.banks': 'Bank Accounts',
    'settings.tab.plan': 'Plan & Features',
    'settings.tab.team': 'Team & Seats',
    'settings.tab.ai': 'AI & Automations',
    'settings.tab.integrations': 'Integrations',

    // Settings: recent sections
    'settings.team.title': 'Team & Seats',
    'settings.team.subtitle': 'Invite teammates, manage roles, and track seat usage for your Business workspace.',
    'settings.banks.title': 'Bank Accounts & Statements',
    'settings.banks.subtitle': 'Import .ofx/.csv bank statements locally with deduplication or connect Open Finance.',
    'settings.rules.title': 'Rules, Goals & Templates',
    'settings.rules.subtitle': 'Customize categories, payment methods, due-date alerts, and reusable templates.',
    'settings.data.title': 'Data & Backup',
    'settings.data.subtitle': 'Export or import complete JSON backups and review storage status.',
    'settings.ai.title': 'AI Assistant & Automations',
    'settings.ai.subtitle': 'Use LiFin OS managed AI or bring your own encrypted API key (BYOK).',
    'settings.integrations.title': 'Connected Integrations',
    'settings.integrations.subtitle': 'Connect Google or Microsoft 365 with minimal, revocable scopes.',

    // Plans & Business
    'plans.personalTab': 'Personal (CPF)',
    'plans.businessTab': 'Business (CNPJ)',
    'plans.monthly': 'Monthly',
    'plans.annual': 'Annual -20%',
    'plans.trialBadge': '14-day free trial · billed on day 15',
    'plans.enterpriseCta': 'Talk to support',

    // Common
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.delete': 'Delete',
    'common.edit': 'Edit',
    'common.restoreDefaults': 'Restore defaults',
    'common.switchAccount': 'Switch account',
    'common.signOut': 'Sign out',
    'common.signIn': 'Sign in',
    'common.language': 'System language',
    'common.languageHint': 'Immediately switches navigation, screens, and settings labels.',
    'coach.module.FINANCE': 'FINANCE',
    'coach.module.ROUTINE': 'ROUTINE',
    'coach.module.GOALS': 'GOALS',
  },
} as const;

export type I18nKey = keyof (typeof I18N_DICT)['pt-BR'];

export function normalizeLanguage(value: unknown): AppLanguage {
  return value === 'en' ? 'en' : 'pt-BR';
}

export function t(language: AppLanguage | undefined, key: I18nKey): string {
  const lang = normalizeLanguage(language);
  return I18N_DICT[lang][key] ?? I18N_DICT['pt-BR'][key];
}

export function getRouteTitleLocalized(pathname: string, language: AppLanguage | undefined): {
  title: string;
  section?: string;
} {
  const lang = normalizeLanguage(language);
  const settings = t(lang, 'nav.settings');
  const map: Record<string, { title: string; section?: string }> = {
    '/home': { title: t(lang, 'nav.overview') },
    '/finances': { title: t(lang, 'nav.finance') },
    '/routine': {
      title: lang === 'en' ? 'Weekly Focus' : 'Foco Semanal',
      section: t(lang, 'nav.routine'),
    },
    '/routine/schedule': {
      title: lang === 'en' ? 'Schedule Grid' : 'Grade Horária',
      section: t(lang, 'nav.routine'),
    },
    '/routine/milestones': {
      title: lang === 'en' ? 'Milestones & Deadlines' : 'Marcos & Prazos',
      section: t(lang, 'nav.routine'),
    },
    '/routine/workouts': { title: t(lang, 'nav.workouts'), section: t(lang, 'nav.routine') },
    '/routine/studies': { title: t(lang, 'nav.studies'), section: t(lang, 'nav.routine') },
    '/goals': { title: t(lang, 'nav.goals') },
    '/performance': { title: t(lang, 'nav.performance') },
    '/assistant': { title: t(lang, 'nav.assistant') },
    '/settings': { title: t(lang, 'settings.tab.account'), section: settings },
    '/settings/appearance': { title: t(lang, 'settings.tab.appearance'), section: settings },
    '/settings/rules': { title: t(lang, 'settings.tab.rules'), section: settings },
    '/settings/data': { title: t(lang, 'settings.tab.data'), section: settings },
    '/settings/banks': { title: t(lang, 'settings.tab.banks'), section: settings },
    '/settings/plan': { title: t(lang, 'settings.tab.plan'), section: settings },
    '/settings/team': { title: t(lang, 'settings.tab.team'), section: settings },
    '/settings/ai': { title: t(lang, 'settings.tab.ai'), section: settings },
    '/settings/integrations': { title: t(lang, 'settings.tab.integrations'), section: settings },
    '/login': { title: lang === 'en' ? 'Access & Session' : 'Acesso & Sessão' },
  };
  return map[pathname] ?? { title: 'LiFin OS' };
}
