export type AppLanguage = 'pt-BR' | 'en';

export const DEFAULT_LANGUAGE: AppLanguage = 'pt-BR';

export const I18N_DICT = {
  'pt-BR': {
    'nav.workspace': 'Workspace',
    'nav.system': 'Sistema',
    'nav.overview': 'Visão Geral',
    'nav.finance': 'Financeiro',
    'nav.routine': 'Rotina',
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
    'topbar.hello': 'Olá',
    'topbar.overviewSubtitle': 'Visão Geral · Panorama financeiro e rotina',
    'topbar.search': 'Buscar…',
    'topbar.quick': 'Rápido',
    'topbar.themeLight': 'Tema claro',
    'topbar.themeDark': 'Tema escuro',
    'topbar.themeSystem': 'Tema do sistema',
    'settings.title': 'Configurações',
    'settings.subtitle': 'Gerencie perfil, aparência, metas, dados, assinatura, IA e integrações.',
    'settings.group.general': 'Geral',
    'settings.group.data': 'Dados',
    'settings.group.billing': 'Assinatura & Conexões',
    'settings.tab.account': 'Conta & Perfil',
    'settings.tab.appearance': 'Aparência',
    'settings.tab.rules': 'Regras & Metas',
    'settings.tab.data': 'Dados & Backup',
    'settings.tab.plan': 'Plano & Recursos',
    'settings.tab.ai': 'IA & Automações',
    'settings.tab.integrations': 'Integrações',
    'common.save': 'Salvar',
    'common.cancel': 'Cancelar',
    'common.restoreDefaults': 'Restaurar padrão',
    'common.switchAccount': 'Trocar conta',
    'common.signOut': 'Sair',
    'common.signIn': 'Entrar',
    'common.language': 'Idioma do sistema',
    'common.languageHint': 'Altera imediatamente os textos principais da navegação e configurações.',
    'coach.module.FINANCE': 'FINANCEIRO',
    'coach.module.ROUTINE': 'ROTINA',
    'coach.module.GOALS': 'METAS',
  },
  en: {
    'nav.workspace': 'Workspace',
    'nav.system': 'System',
    'nav.overview': 'Overview',
    'nav.finance': 'Finance',
    'nav.routine': 'Routine',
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
    'topbar.hello': 'Hello',
    'topbar.overviewSubtitle': 'Overview · Financial & routine pulse',
    'topbar.search': 'Search…',
    'topbar.quick': 'Quick add',
    'topbar.themeLight': 'Light theme',
    'topbar.themeDark': 'Dark theme',
    'topbar.themeSystem': 'System theme',
    'settings.title': 'Settings',
    'settings.subtitle': 'Manage profile, appearance, rules, data, plan, AI, and integrations.',
    'settings.group.general': 'General',
    'settings.group.data': 'Data',
    'settings.group.billing': 'Billing & Connections',
    'settings.tab.account': 'Account & Profile',
    'settings.tab.appearance': 'Appearance',
    'settings.tab.rules': 'Rules & Goals',
    'settings.tab.data': 'Data & Backup',
    'settings.tab.plan': 'Plan & Features',
    'settings.tab.ai': 'AI & Automations',
    'settings.tab.integrations': 'Integrations',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.restoreDefaults': 'Restore defaults',
    'common.switchAccount': 'Switch account',
    'common.signOut': 'Sign out',
    'common.signIn': 'Sign in',
    'common.language': 'System language',
    'common.languageHint': 'Immediately switches main navigation and settings labels.',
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
    '/routine': { title: t(lang, 'nav.routine') },
    '/goals': { title: t(lang, 'nav.performance') },
    '/performance': { title: t(lang, 'nav.performance') },
    '/assistant': { title: t(lang, 'nav.assistant') },
    '/settings': { title: t(lang, 'settings.tab.account'), section: settings },
    '/settings/appearance': { title: t(lang, 'settings.tab.appearance'), section: settings },
    '/settings/rules': { title: t(lang, 'settings.tab.rules'), section: settings },
    '/settings/data': { title: t(lang, 'settings.tab.data'), section: settings },
    '/settings/plan': { title: t(lang, 'settings.tab.plan'), section: settings },
    '/settings/ai': { title: t(lang, 'settings.tab.ai'), section: settings },
    '/settings/integrations': { title: t(lang, 'settings.tab.integrations'), section: settings },
    '/login': { title: lang === 'en' ? 'Access & Session' : 'Acesso & Sessão' },
  };
  return map[pathname] ?? { title: 'LiFin OS' };
}
