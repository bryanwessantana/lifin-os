import {
  CalendarCheck,
  Gem,
  KeyRound,
  LayoutDashboard,
  Palette,
  PlugZap,
  Settings,
  SlidersHorizontal,
  Target,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureId } from '@/lib/plans';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Feature exigida pelo plano (ver `src/lib/plans.ts`). */
  feature?: FeatureId;
}

export const MAIN_NAV: NavItem[] = [
  { href: '/', label: 'Visão Geral', icon: LayoutDashboard },
  { href: '/financeiro', label: 'Financeiro', icon: Wallet, feature: 'finance' },
  { href: '/rotina', label: 'Rotina', icon: CalendarCheck, feature: 'routine' },
  { href: '/performance', label: 'Performance', icon: Target, feature: 'performance' },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
];

export const SETTINGS_NAV: NavItem[] = [
  { href: '/configuracoes', label: 'Conta & Perfil', icon: UserRound },
  { href: '/configuracoes/aparencia', label: 'Aparência', icon: Palette },
  { href: '/configuracoes/regras', label: 'Regras & Metas', icon: SlidersHorizontal },
  { href: '/configuracoes/plano', label: 'Plano & Recursos', icon: Gem },
  { href: '/configuracoes/integracoes', label: 'Integrações', icon: PlugZap },
];

const ROUTE_META: Record<string, { title: string; section?: string; icon: LucideIcon }> = {
  '/': { title: 'Visão Geral', icon: LayoutDashboard },
  '/financeiro': { title: 'Financeiro', icon: Wallet },
  '/rotina': { title: 'Rotina Semanal', icon: CalendarCheck },
  '/performance': { title: 'Performance', icon: Target },
  '/configuracoes': { title: 'Conta & Perfil', section: 'Configurações', icon: UserRound },
  '/configuracoes/aparencia': { title: 'Aparência', section: 'Configurações', icon: Palette },
  '/configuracoes/regras': { title: 'Regras & Metas', section: 'Configurações', icon: SlidersHorizontal },
  '/configuracoes/plano': { title: 'Plano & Recursos', section: 'Configurações', icon: Gem },
  '/configuracoes/integracoes': { title: 'Integrações', section: 'Configurações', icon: PlugZap },
  '/login': { title: 'Acesso & Sessão', icon: KeyRound },
};

export function getRouteMeta(pathname: string) {
  return ROUTE_META[pathname] ?? { title: 'Life & Finance OS', icon: LayoutDashboard };
}

export function isActivePath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}
