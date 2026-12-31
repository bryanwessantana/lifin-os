import {
  BookOpen,
  CalendarCheck,
  CalendarClock,
  Database,
  Dumbbell,
  Flag,
  Gem,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Palette,
  PiggyBank,
  PlugZap,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { I18nKey } from '@/lib/i18n';
import type { FeatureId } from '@/lib/plans';

export interface NavItem {
  href: string;
  label: string;
  i18nKey: I18nKey;
  icon: LucideIcon;
  /** Feature exigida pelo plano (ver `src/lib/plans.ts`). */
  feature?: FeatureId;
  /** Agrupamento visual na sidebar. */
  group?: 'finance' | 'routine' | 'assistant' | 'footer';
}

export const MAIN_NAV: NavItem[] = [
  {
    href: '/home',
    label: 'Visão Geral',
    i18nKey: 'nav.overview',
    icon: LayoutDashboard,
    group: 'finance',
  },
  {
    href: '/finances',
    label: 'Financeiro',
    i18nKey: 'nav.finance',
    icon: Wallet,
    feature: 'finance',
    group: 'finance',
  },
  {
    href: '/goals',
    label: 'Reservas & Metas',
    i18nKey: 'nav.goals',
    icon: PiggyBank,
    feature: 'goals',
    group: 'finance',
  },
  {
    href: '/routine',
    label: 'Rotina',
    i18nKey: 'nav.routine',
    icon: CalendarCheck,
    feature: 'routine',
    group: 'routine',
  },
  {
    href: '/routine/schedule',
    label: 'Grade Horária',
    i18nKey: 'nav.schedule',
    icon: CalendarClock,
    feature: 'routine',
    group: 'routine',
  },
  {
    href: '/routine/milestones',
    label: 'Marcos & Prazos',
    i18nKey: 'nav.milestones',
    icon: Flag,
    feature: 'routine',
    group: 'routine',
  },
  {
    href: '/routine/workouts',
    label: 'Treinos',
    i18nKey: 'nav.workouts',
    icon: Dumbbell,
    feature: 'routine',
    group: 'routine',
  },
  {
    href: '/routine/studies',
    label: 'Estudos',
    i18nKey: 'nav.studies',
    icon: BookOpen,
    feature: 'routine',
    group: 'routine',
  },
  {
    href: '/performance',
    label: 'Performance',
    i18nKey: 'nav.performance',
    icon: Target,
    feature: 'performance',
    group: 'routine',
  },
  {
    href: '/assistant',
    label: 'Assistente IA',
    i18nKey: 'nav.assistant',
    icon: Sparkles,
    feature: 'aiAssistant',
    group: 'assistant',
  },
  {
    href: '/settings',
    label: 'Configurações',
    i18nKey: 'nav.settings',
    icon: Settings,
    group: 'footer',
  },
];

export const SETTINGS_NAV: NavItem[] = [
  { href: '/settings', label: 'Conta & Perfil', i18nKey: 'settings.tab.account', icon: UserRound },
  { href: '/settings/appearance', label: 'Aparência', i18nKey: 'settings.tab.appearance', icon: Palette },
  { href: '/settings/rules', label: 'Regras & Metas', i18nKey: 'settings.tab.rules', icon: SlidersHorizontal },
  { href: '/settings/data', label: 'Dados & Backup', i18nKey: 'settings.tab.data', icon: Database },
  { href: '/settings/banks', label: 'Contas Bancárias', i18nKey: 'settings.tab.banks', icon: Landmark },
  { href: '/settings/plan', label: 'Plano & Recursos', i18nKey: 'settings.tab.plan', icon: Gem },
  { href: '/settings/team', label: 'Equipe & Assentos', i18nKey: 'settings.tab.team', icon: Users },
  { href: '/settings/ai', label: 'IA & Automações', i18nKey: 'settings.tab.ai', icon: Sparkles },
  { href: '/settings/integrations', label: 'Integrações', i18nKey: 'settings.tab.integrations', icon: PlugZap },
];

const ROUTE_META: Record<string, { title: string; section?: string; icon: LucideIcon }> = {
  '/home': { title: 'Visão Geral', icon: LayoutDashboard },
  '/finances': { title: 'Financeiro', icon: Wallet },
  '/goals': { title: 'Reservas & Metas', icon: PiggyBank },
  '/routine': { title: 'Foco Semanal', section: 'Rotina', icon: CalendarCheck },
  '/routine/schedule': { title: 'Grade Horária', section: 'Rotina', icon: CalendarClock },
  '/routine/milestones': { title: 'Marcos & Prazos', section: 'Rotina', icon: Flag },
  '/routine/workouts': { title: 'Treinos', section: 'Rotina', icon: Dumbbell },
  '/routine/studies': { title: 'Estudos', section: 'Rotina', icon: BookOpen },
  '/performance': { title: 'Performance', icon: Target },
  '/assistant': { title: 'Assistente IA', icon: Sparkles },
  '/settings': { title: 'Conta & Perfil', section: 'Configurações', icon: UserRound },
  '/settings/appearance': { title: 'Aparência', section: 'Configurações', icon: Palette },
  '/settings/rules': { title: 'Regras & Metas', section: 'Configurações', icon: SlidersHorizontal },
  '/settings/data': { title: 'Dados & Backup', section: 'Configurações', icon: Database },
  '/settings/banks': { title: 'Contas Bancárias', section: 'Configurações', icon: Landmark },
  '/settings/plan': { title: 'Plano & Recursos', section: 'Configurações', icon: Gem },
  '/settings/team': { title: 'Equipe & Assentos', section: 'Configurações', icon: Users },
  '/settings/ai': { title: 'IA & Automações', section: 'Configurações', icon: Sparkles },
  '/settings/integrations': { title: 'Integrações', section: 'Configurações', icon: PlugZap },
  '/login': { title: 'Acesso & Sessão', icon: KeyRound },
};

export function getRouteMeta(pathname: string) {
  return ROUTE_META[pathname] ?? { title: 'LiFin OS', icon: LayoutDashboard };
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === '/home') return pathname === '/home';
  if (href === '/routine') return pathname === '/routine';
  return pathname === href || pathname.startsWith(`${href}/`);
}
