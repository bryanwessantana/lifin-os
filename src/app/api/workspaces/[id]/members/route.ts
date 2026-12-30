import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { users, workspaceInvites, workspaceMembers, workspaces } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { isValidUuid } from '@/lib/server/dataValidation';
import type {
  WorkspaceMemberDto,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspaceTeamSnapshot,
} from '@/lib/workspaces';

function isMissingTableError(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === '42P01' || code === '42703';
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'invalid_workspace_id' }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'database_not_configured' }, { status: 503 });
  }

  const { userId } = auth.session;

  try {
    const [ws] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, id))
      .limit(1);

    if (!ws) {
      return NextResponse.json({ error: 'workspace_not_found' }, { status: 404 });
    }

    const memberRows = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        joinedAt: workspaceMembers.joinedAt,
        createdAt: workspaceMembers.createdAt,
        displayName: users.displayName,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, id));

    const callerMember = memberRows.find((m) => m.userId === userId);
    const callerRole: WorkspaceRole | null =
      ws.ownerUserId === userId ? 'owner' : (callerMember?.role ?? null);

    if (!callerRole) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    let pendingRows: Array<{
      id: string;
      email: string;
      role: WorkspaceRole;
      createdAt: Date;
    }> = [];

    try {
      pendingRows = await db
        .select({
          id: workspaceInvites.id,
          email: workspaceInvites.email,
          role: workspaceInvites.role,
          createdAt: workspaceInvites.createdAt,
        })
        .from(workspaceInvites)
        .where(
          and(
            eq(workspaceInvites.workspaceId, id),
            eq(workspaceInvites.status, 'pending'),
          ),
        );
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }

    const members: WorkspaceMemberDto[] = [
      ...memberRows.map((m) => ({
        id: m.id,
        userId: m.userId,
        displayName: m.displayName,
        email: m.email,
        avatarUrl: m.avatarUrl ?? null,
        role: m.role,
        status: 'active' as const,
        joinedAt: m.joinedAt.toISOString(),
        invitedAt: m.createdAt.toISOString(),
      })),
      ...pendingRows.map((inv) => ({
        id: inv.id,
        userId: null,
        displayName: inv.email.split('@')[0] || inv.email,
        email: inv.email,
        avatarUrl: null,
        role: inv.role,
        status: 'pending' as const,
        joinedAt: null,
        invitedAt: inv.createdAt.toISOString(),
      })),
    ];

    const workspaceSummary: WorkspaceSummary = {
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      type: ws.type,
      taxDocument: ws.taxDocument ?? null,
      currency: ws.currency,
      seatLimit: ws.seatLimit,
      role: callerRole,
      memberCount: memberRows.length,
      createdAt: ws.createdAt.toISOString(),
    };

    const snapshot: WorkspaceTeamSnapshot = {
      workspace: workspaceSummary,
      usedSeats: memberRows.length + pendingRows.length,
      pendingInvitesCount: pendingRows.length,
      seatLimit: ws.seatLimit,
      callerRole,
      members,
    };

    return NextResponse.json(
      { ok: true, team: snapshot },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[GET /api/workspaces/[id]/members] Erro:', err);
    return NextResponse.json(
      { error: 'members_fetch_failed', message: 'Não foi possível carregar os membros.' },
      { status: 500 },
    );
  }
}
