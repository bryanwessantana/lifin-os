'use client';

import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  Loader2,
  Mail,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatTile } from '@/components/ui/StatTile';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  WORKSPACE_ROLE_LABELS,
  canManageWorkspaceTeam,
  formatTaxDocument,
  isValidInviteEmail,
  type WorkspaceMemberDto,
  type WorkspaceRole,
  type WorkspaceTeamSnapshot,
} from '@/lib/workspaces';

const ROLE_TONE: Record<WorkspaceRole, BadgeTone> = {
  owner: 'violet',
  admin: 'cyan',
  member: 'neutral',
};

const LOCAL_TEAM_KEY_PREFIX = 'lifin-os:local-team:v1:';

function loadLocalMembers(workspaceId: string, ownerName: string, ownerEmail: string): WorkspaceMemberDto[] {
  const ownerRow: WorkspaceMemberDto = {
    id: `owner-${workspaceId}`,
    userId: 'local-owner',
    displayName: ownerName,
    email: ownerEmail || 'owner@empresa.local',
    avatarUrl: null,
    role: 'owner',
    status: 'active',
    joinedAt: new Date(0).toISOString(),
    invitedAt: new Date(0).toISOString(),
  };
  if (typeof window === 'undefined') return [ownerRow];
  try {
    const raw = window.localStorage.getItem(`${LOCAL_TEAM_KEY_PREFIX}${workspaceId}`);
    const extras = raw ? (JSON.parse(raw) as WorkspaceMemberDto[]) : [];
    return Array.isArray(extras) ? [ownerRow, ...extras] : [ownerRow];
  } catch {
    return [ownerRow];
  }
}

function saveLocalExtraMembers(workspaceId: string, allMembers: WorkspaceMemberDto[]) {
  if (typeof window === 'undefined') return;
  try {
    const extras = allMembers.filter((m) => m.role !== 'owner');
    window.localStorage.setItem(
      `${LOCAL_TEAM_KEY_PREFIX}${workspaceId}`,
      JSON.stringify(extras),
    );
  } catch {
    // ignore
  }
}

export default function TeamSettingsPage() {
  const {
    isCloudSession,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    setCreateWorkspaceOpen,
    refreshWorkspaces,
    accountProfile,
    authSession,
  } = useLifeOs();

  const isBusiness = activeWorkspace.type === 'business';
  const businessWorkspaces = workspaces.filter((w) => w.type === 'business');

  const [team, setTeam] = useState<WorkspaceTeamSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Formulário de convite
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    inviteUrl?: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    if (!isBusiness) {
      setTeam(null);
      return;
    }

    if (!isCloudSession) {
      const localMembers = loadLocalMembers(
        activeWorkspace.id,
        accountProfile.displayName,
        authSession.email ?? 'voce@lifinos.app',
      );
      const pendingCount = localMembers.filter((m) => m.status === 'pending').length;
      setTeam({
        workspace: activeWorkspace,
        usedSeats: localMembers.length,
        pendingInvitesCount: pendingCount,
        seatLimit: activeWorkspace.seatLimit,
        callerRole: 'owner',
        members: localMembers,
      });
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/members`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const payload = (await res.json().catch(() => null)) as {
        team?: WorkspaceTeamSnapshot;
        message?: string;
      } | null;
      if (!res.ok || !payload?.team) {
        setLoadError(payload?.message || 'Não foi possível carregar os membros deste workspace.');
        return;
      }
      setTeam(payload.team);
    } catch {
      setLoadError('Falha de conexão ao carregar a equipe.');
    } finally {
      setIsLoading(false);
    }
  }, [
    accountProfile.displayName,
    activeWorkspace,
    authSession.email,
    isBusiness,
    isCloudSession,
  ]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadTeam();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadTeam]);

  const copyLink = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      // ignore
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteFeedback(null);
    const cleanedEmail = inviteEmail.trim().toLowerCase();
    if (!isValidInviteEmail(cleanedEmail)) {
      setInviteFeedback({ type: 'error', message: 'Informe um endereço de e-mail válido.' });
      return;
    }

    if (!isCloudSession) {
      if (!team) return;
      if (team.usedSeats >= team.seatLimit) {
        setInviteFeedback({
          type: 'error',
          message: `Limite de assentos atingido (${team.usedSeats}/${team.seatLimit}).`,
        });
        return;
      }
      if (team.members.some((m) => m.email.toLowerCase() === cleanedEmail)) {
        setInviteFeedback({
          type: 'error',
          message: 'Este e-mail já está na equipe ou possui convite pendente.',
        });
        return;
      }
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const inviteUrl = `${origin}/login?invite=demo-${Date.now().toString(36)}&workspace=${encodeURIComponent(activeWorkspace.slug)}`;
      const newMember: WorkspaceMemberDto = {
        id: `inv-${Date.now().toString(36)}`,
        userId: null,
        displayName: cleanedEmail.split('@')[0] || cleanedEmail,
        email: cleanedEmail,
        avatarUrl: null,
        role: inviteRole,
        status: 'pending',
        joinedAt: null,
        invitedAt: new Date().toISOString(),
        inviteUrl,
      };
      const nextMembers = [...team.members, newMember];
      saveLocalExtraMembers(activeWorkspace.id, nextMembers);
      setTeam({
        ...team,
        members: nextMembers,
        usedSeats: nextMembers.length,
        pendingInvitesCount: team.pendingInvitesCount + 1,
      });
      setInviteEmail('');
      setInviteFeedback({
        type: 'success',
        message: 'Convite gerado! Copie o link abaixo para compartilhar com o membro.',
        inviteUrl,
      });
      return;
    }

    setIsInviting(true);
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/invites`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanedEmail, role: inviteRole }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        member?: WorkspaceMemberDto;
        inviteUrl?: string;
        emailDelivered?: boolean;
        emailProvider?: string;
        message?: string;
      } | null;

      if (!res.ok || !payload?.ok) {
        setInviteFeedback({
          type: 'error',
          message: payload?.message || 'Não foi possível enviar o convite.',
        });
        return;
      }

      setInviteEmail('');
      setInviteFeedback({
        type: 'success',
        message:
          payload.emailDelivered && payload.emailProvider !== 'console'
            ? `Convite enviado por e-mail (${payload.emailProvider}) e link disponível para cópia.`
            : 'Convite registrado! Copie o link abaixo para enviar ao colaborador.',
        inviteUrl: payload.inviteUrl,
      });
      await loadTeam();
      await refreshWorkspaces();
    } catch {
      setInviteFeedback({
        type: 'error',
        message: 'Falha de conexão ao enviar o convite.',
      });
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveOrRevoke = async (member: WorkspaceMemberDto) => {
    if (!team) return;
    if (!isCloudSession) {
      const nextMembers = team.members.filter((m) => m.id !== member.id);
      saveLocalExtraMembers(activeWorkspace.id, nextMembers);
      setTeam({
        ...team,
        members: nextMembers,
        usedSeats: nextMembers.length,
        pendingInvitesCount: nextMembers.filter((m) => m.status === 'pending').length,
      });
      return;
    }

    const kind = member.status === 'active' ? 'member' : 'invite';
    const res = await fetch(
      `/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/invites?targetId=${encodeURIComponent(member.id)}&kind=${kind}`,
      {
        method: 'DELETE',
        credentials: 'same-origin',
      },
    );
    if (res.ok) {
      await loadTeam();
      await refreshWorkspaces();
    }
  };

  /* -------------------- Vista quando o workspace ativo é Pessoal (CPF) -------------------- */
  if (!isBusiness) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader
            icon={<Users />}
            title="Equipe & Assentos (Business CNPJ)"
            description="Você está no seu workspace Pessoal (CPF). Crie ou selecione um workspace Business para convidar membros e gerenciar assentos."
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setCreateWorkspaceOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Criar workspace Business
              </Button>
            }
          />
          <CardContent className="space-y-5">
            {businessWorkspaces.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Seus workspaces Business
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {businessWorkspaces.map((ws) => (
                    <div
                      key={ws.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {ws.name}
                        </p>
                        <p className="font-mono text-xs text-[var(--text-muted)]">
                          {formatTaxDocument(ws.taxDocument) ?? 'CNPJ não informado'} ·{' '}
                          {ws.memberCount}/{ws.seatLimit} assentos
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveWorkspaceId(ws.id)}
                      >
                        Abrir
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <Badge tone="violet">Owner</Badge>
                <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                  Controle total
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Gerencia assinatura, CNPJ, assentos da equipe e todos os lançamentos.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <Badge tone="cyan">Admin</Badge>
                <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                  Gestão operacional
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Convida membros, organiza centros de custo e aprova lançamentos da equipe.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <Badge tone="neutral">Member</Badge>
                <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                  Prestação de contas
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Registra despesas por projeto via foto/áudio e acompanha sua rotina.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/25 bg-violet-500/8 px-4 py-3.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                Precisa comparar os planos <strong className="text-[var(--text-primary)]">Starter (3)</strong>,{' '}
                <strong className="text-[var(--text-primary)]">Team (10)</strong> e{' '}
                <strong className="text-[var(--text-primary)]">Scale (25 assentos)</strong>?
              </span>
              <Link href="/planos" className={buttonClasses('outline', 'sm')}>
                Ver planos Business
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* -------------------- Vista do Workspace Business (CNPJ) -------------------- */
  const usedSeats = team?.usedSeats ?? activeWorkspace.memberCount;
  const seatLimit = team?.seatLimit ?? activeWorkspace.seatLimit;
  const seatPercent = Math.min(100, Math.round((usedSeats / Math.max(1, seatLimit)) * 100));
  const callerRole = team?.callerRole ?? activeWorkspace.role;
  const canManage = canManageWorkspaceTeam(callerRole);
  const formattedCnpj = formatTaxDocument(activeWorkspace.taxDocument);

  return (
    <div className="space-y-6">
      {/* Resumo de assentos e papel */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          featured
          label="Workspace ativo"
          icon={<Building2 />}
          tone="violet"
          value={<span className="truncate text-lg">{activeWorkspace.name}</span>}
          hint={formattedCnpj ? `CNPJ ${formattedCnpj}` : 'Business · CNPJ opcional'}
        />

        <StatTile
          label="Assentos usados"
          icon={<Users />}
          tone={seatPercent >= 90 ? 'amber' : 'cyan'}
          value={`${usedSeats} / ${seatLimit}`}
          progress={seatPercent}
          hint={
            usedSeats >= seatLimit
              ? 'Limite atingido — faça upgrade para mais assentos'
              : `${seatLimit - usedSeats} ${seatLimit - usedSeats === 1 ? 'assento disponível' : 'assentos disponíveis'}`
          }
        />

        <StatTile
          label="Convites pendentes"
          icon={<Mail />}
          tone="amber"
          value={team?.pendingInvitesCount ?? 0}
          hint="Aguardando primeiro acesso"
        />

        <StatTile
          label="Seu papel"
          icon={<Shield />}
          tone="emerald"
          value={WORKSPACE_ROLE_LABELS[callerRole]}
          hint={canManage ? 'Pode convidar e gerenciar equipe' : 'Acesso de colaborador'}
        />
      </div>

      {/* Formulário de Convite */}
      {canManage && (
        <Card>
          <CardHeader
            icon={<UserPlus />}
            title="Convidar membro"
            description="Envie um convite por e-mail (via EmailProvider) ou compartilhe o link gerado diretamente."
          />
          <CardContent className="space-y-3.5">
            <form
              onSubmit={(e) => void handleInvite(e)}
              className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end"
            >
              <div>
                <label
                  htmlFor="invite-member-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  E-mail do colaborador
                </label>
                <Input
                  id="invite-member-email"
                  inputSize="sm"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-member-role"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Papel
                </label>
                <Select
                  id="invite-member-role"
                  selectSize="sm"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'admin' | 'member')}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </Select>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="w-full sm:w-auto"
                disabled={isInviting || usedSeats >= seatLimit}
                icon={
                  isInviting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )
                }
              >
                {isInviting ? 'Convidando…' : 'Convidar'}
              </Button>
            </form>

            {inviteFeedback && (
              <div
                role="status"
                className={
                  inviteFeedback.type === 'error'
                    ? 'rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300'
                    : 'space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-800 dark:text-emerald-200'
                }
              >
                <p className="font-medium">{inviteFeedback.message}</p>
                {inviteFeedback.inviteUrl && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <code className="block min-w-0 flex-1 truncate rounded-lg border border-emerald-500/25 bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                      {inviteFeedback.inviteUrl}
                    </code>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void copyLink(inviteFeedback.inviteUrl!, 'latest')}
                      icon={
                        copiedKey === 'latest' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )
                      }
                    >
                      {copiedKey === 'latest' ? 'Copiado!' : 'Copiar link'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Listagem de Membros e Convites */}
      <Card>
        <CardHeader
          icon={<Users />}
          title="Membros do workspace"
          description="Colaboradores ativos e convites pendentes vinculados a esta empresa."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateWorkspaceOpen(true)}
              icon={<Plus className="h-3.5 w-3.5" />}
            >
              Nova empresa
            </Button>
          }
        />

        {loadError && (
          <CardContent>
            <p className="text-xs text-rose-600 dark:text-rose-400">{loadError}</p>
          </CardContent>
        )}

        {isLoading && !team ? (
          <CardContent className="flex items-center gap-2 py-8 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Carregando membros…
          </CardContent>
        ) : (
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Membro</TableHead>
                  <TableHead>Papel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(team?.members ?? []).map((member) => {
                  const initials = member.displayName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase();
                  return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar
                            src={member.avatarUrl ?? undefined}
                            initials={initials || 'U'}
                            name={member.displayName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {member.displayName}
                            </p>
                            <p className="truncate text-xs text-[var(--text-muted)]">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge tone={ROLE_TONE[member.role]}>
                          {WORKSPACE_ROLE_LABELS[member.role]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge tone={member.status === 'active' ? 'emerald' : 'amber'}>
                          {member.status === 'active' ? 'Ativo' : 'Convite pendente'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {member.inviteUrl && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void copyLink(member.inviteUrl!, member.id)}
                              icon={
                                copiedKey === member.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )
                              }
                            >
                              {copiedKey === member.id ? 'Copiado' : 'Link'}
                            </Button>
                          )}
                          {canManage && member.role !== 'owner' && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void handleRemoveOrRevoke(member)}
                              aria-label={
                                member.status === 'active'
                                  ? `Remover ${member.displayName}`
                                  : `Revogar convite de ${member.email}`
                              }
                              className="text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                              icon={<Trash2 className="h-4 w-4" />}
                            />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
