/**
 * Tipos e helpers compartilhados para Multi-Workspace (Pessoal CPF vs. Business CNPJ),
 * papéis de equipe e validação de documentos/convites.
 */

export type WorkspaceType = 'personal' | 'business';
export type WorkspaceRole = 'owner' | 'admin' | 'member';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  taxDocument: string | null;
  currency: string;
  seatLimit: number;
  role: WorkspaceRole;
  memberCount: number;
  createdAt: string;
  /** URL opcional da logo da empresa (ou derivada do domínio corporativo). */
  logoUrl?: string | null;
  /** Domínio opcional da empresa (ex.: `empresa.com.br`) para suporte futuro a logo automática. */
  companyDomain?: string | null;
  /** true apenas para o workspace pessoal implícito antes de persistir no banco. */
  isDefaultPersonal?: boolean;
}

export interface WorkspaceMemberDto {
  id: string;
  userId: string | null;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  status: 'active' | 'pending';
  joinedAt: string | null;
  invitedAt: string;
  inviteUrl?: string;
}

export interface WorkspaceTeamSnapshot {
  workspace: WorkspaceSummary;
  usedSeats: number;
  pendingInvitesCount: number;
  seatLimit: number;
  callerRole: WorkspaceRole;
  members: WorkspaceMemberDto[];
}

export const DEFAULT_PERSONAL_WORKSPACE_ID = 'personal-default';

export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};

export function createDefaultPersonalWorkspace(
  ownerName?: string,
): WorkspaceSummary {
  return {
    id: DEFAULT_PERSONAL_WORKSPACE_ID,
    name: ownerName?.trim() ? `Pessoal · ${ownerName.trim().split(/\s+/)[0]}` : 'Pessoal (CPF)',
    slug: 'pessoal',
    type: 'personal',
    taxDocument: null,
    currency: 'BRL',
    seatLimit: 1,
    role: 'owner',
    memberCount: 1,
    createdAt: new Date(0).toISOString(),
    isDefaultPersonal: true,
  };
}

/** Remove caracteres não numéricos de CPF/CNPJ e valida tamanho (11 ou 14 dígitos). */
export function normalizeTaxDocument(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length !== 14 && digits.length !== 11) {
    return null;
  }
  return digits;
}

/** Formata CNPJ (14 dígitos) ou CPF (11 dígitos) para exibição limpa. */
export function formatTaxDocument(digits: string | null | undefined): string | null {
  if (!digits) return null;
  const clean = digits.replace(/\D/g, '');
  if (clean.length === 14) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}/${clean.slice(8, 12)}-${clean.slice(12)}`;
  }
  if (clean.length === 11) {
    return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9)}`;
  }
  return digits;
}

export function slugifyWorkspaceName(name: string, suffix?: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  const cleanBase = base || 'empresa';
  return suffix ? `${cleanBase}-${suffix}` : cleanBase;
}

export function isValidInviteEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function canManageWorkspaceTeam(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin';
}
