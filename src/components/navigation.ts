import {
  CalendarCheck,
  Database,
  Gem,
  KeyRound,
  LayoutDashboard,
  Palette,
  PlugZap,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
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
}

export const MAIN_NAV: NavItem[] = [
  { href: '/home', label: 'Visão Geral', i18nKey: 'nav.overview', icon: LayoutDashboard },
  { href: '/finances', label: 'Financeiro', i18nKey: 'nav.finance', icon: Wallet, feature: 'finance' },
  { href: '/routine', label: 'Rotina', i18nKey: 'nav.routine', icon: CalendarCheck, feature: 'routine' },
  { href: '/performance', label: 'Performance', i18nKey: 'nav.performance', icon: Target, feature: 'performance' },
  { href: '/settings', label: 'Configurações', i18nKey: 'nav.settings', icon: Settings },
];

export const SETTINGS_NAV: NavItem[] = [
  { href: '/settings', label: 'Conta & Perfil', i18nKey: 'settings.tab.account', icon: UserRound },
  { href: '/settings/appearance', label: 'Aparência', i18nKey: 'settings.tab.appearance', icon: Palette },
  { href: '/settings/rules', label: 'Regras & Metas', i18nKey: 'settings.tab.rules', icon: SlidersHorizontal },
  { href: '/settings/data', label: 'Dados & Backup', i18nKey: 'settings.tab.data', icon: Database },
  { href: '/settings/plan', label: 'Plano & Recursos', i18nKey: 'settings.tab.plan', icon: Gem },
  { href: '/settings/ai', label: 'IA & Automações', i18nKey: 'settings.tab.ai', icon: Sparkles },
  { href: '/settings/integrations', label: 'Integrações', i18nKey: 'settings.tab.integrations', icon: PlugZap },
];

const ROUTE_META: Record<string, { title: string; section?: string; icon: LucideIcon }> = {
  '/home': { title: 'Visão Geral', icon: LayoutDashboard },
  '/finances': { title: 'Financeiro', icon: Wallet },
  '/routine': { title: 'Rotina Semanal', icon: CalendarCheck },
  '/goals': { title: 'Metas', icon: Target },
  '/performance': { title: 'Performance', icon: Target },
  '/assistant': { title: 'Assistente IA', icon: Sparkles },
  '/settings': { title: 'Conta & Perfil', section: 'Configurações', icon: UserRound },
  '/settings/appearance': { title: 'Aparência', section: 'Configurações', icon: Palette },
  '/settings/rules': { title: 'Regras & Metas', section: 'Configurações', icon: SlidersHorizontal },
  '/settings/data': { title: 'Dados & Backup', section: 'Configurações', icon: Database },
  '/settings/plan': { title: 'Plano & Recursos', section: 'Configurações', icon: Gem },
  '/settings/ai': { title: 'IA & Automações', section: 'Configurações', icon: Sparkles },
  '/settings/integrations': { title: 'Integrações', section: 'Configurações', icon: PlugZap },
  '/login': { title: 'Acesso & Sessão', icon: KeyRound },
};

export function getRouteMeta(pathname: string) {
  return ROUTE_META[pathname] ?? { title: 'Life & Finance OS', icon: LayoutDashboard };
}

export function isActivePath(pathname: string, href: string): boolean {
  return href === '/home' ? pathname === '/home' : pathname === href || pathname.startsWith(`${href}/`);
}
