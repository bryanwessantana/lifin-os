import { and, eq } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { users, workspaceInvites, workspaceMembers, workspaces } from '@/db/schema';
import { getEmailProvider } from '@/lib/providers/email';
import { requireSession } from '@/lib/server/auth';
import { isValidUuid } from '@/lib/server/dataValidation';
import {
  canManageWorkspaceTeam,
  isValidInviteEmail,
  type WorkspaceMemberDto,
  type WorkspaceRole,
} from '@/lib/workspaces';

function isMissingTableError(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === '42P01' || code === '42703';
}

function resolveAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fallback
    }
  }
  return request.nextUrl.origin;
}

export async function POST(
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
  if (!isValidInviteEmail(email)) {
    return NextResponse.json(
      { error: 'invalid_email', message: 'Informe um e-mail válido para o convite.' },
      { status: 400 },
    );
  }

  const role: WorkspaceRole = record.role === 'admin' ? 'admin' : 'member';
  const { userId, user } = auth.session;

  try {
    const [ws] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, id))
      .limit(1);

    if (!ws) {
      return NextResponse.json({ error: 'workspace_not_found' }, { status: 404 });
    }

    const existingMembers = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        email: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, id));

    const caller = existingMembers.find((m) => m.userId === userId);
    const callerRole: WorkspaceRole | null =
      ws.ownerUserId === userId ? 'owner' : (caller?.role ?? null);

    if (!callerRole || !canManageWorkspaceTeam(callerRole)) {
      return NextResponse.json(
        {
          error: 'forbidden',
          message: 'Apenas Owner ou Admin podem convidar novos membros.',
        },
        { status: 403 },
      );
    }

    if (existingMembers.some((m) => m.email.toLowerCase() === email)) {
      return NextResponse.json(
        { error: 'already_member', message: 'Este e-mail já faz parte deste workspace.' },
        { status: 409 },
      );
    }

    let pendingCount = 0;
    try {
      const pendingRows = await db
        .select({ id: workspaceInvites.id, email: workspaceInvites.email })
        .from(workspaceInvites)
        .where(
          and(
            eq(workspaceInvites.workspaceId, id),
            eq(workspaceInvites.status, 'pending'),
          ),
        );
      pendingCount = pendingRows.length;
      if (pendingRows.some((p) => p.email.toLowerCase() === email)) {
        return NextResponse.json(
          { error: 'already_invited', message: 'Já existe um convite pendente para este e-mail.' },
          { status: 409 },
        );
      }
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }

    const usedSeats = existingMembers.length + pendingCount;
    if (usedSeats >= ws.seatLimit) {
      return NextResponse.json(
        {
          error: 'seat_limit_reached',
          message: `Limite de assentos atingido (${usedSeats}/${ws.seatLimit}). Faça upgrade do plano Business para liberar mais assentos.`,
        },
        { status: 409 },
      );
    }

    const rawToken = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const origin = resolveAppOrigin(request);
    const inviteUrl = `${origin}/login?invite=${encodeURIComponent(rawToken)}&workspace=${encodeURIComponent(ws.slug)}`;

    // Se o usuário já existe no LiFin OS, vincula diretamente em workspace_members
    const [existingUser] = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let createdMember: WorkspaceMemberDto;
    const now = new Date();

    if (existingUser) {
      const [inserted] = await db
        .insert(workspaceMembers)
        .values({
          workspaceId: id,
          userId: existingUser.id,
          role,
          invitedEmail: email,
        })
        .returning();

      createdMember = {
        id: inserted.id,
        userId: existingUser.id,
        displayName: existingUser.displayName,
        email: existingUser.email,
        avatarUrl: existingUser.avatarUrl ?? null,
        role: inserted.role,
        status: 'active',
        joinedAt: inserted.joinedAt.toISOString(),
        invitedAt: inserted.createdAt.toISOString(),
        inviteUrl,
      };
    } else {
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      let inviteId = `inv-${Date.now()}`;
      try {
        const [insertedInvite] = await db
          .insert(workspaceInvites)
          .values({
            workspaceId: id,
            email,
            role,
            tokenHash,
            status: 'pending',
            invitedByUserId: userId,
            expiresAt,
          })
          .returning();
        inviteId = insertedInvite.id;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }

      createdMember = {
        id: inviteId,
        userId: null,
        displayName: email.split('@')[0] || email,
        email,
        avatarUrl: null,
        role,
        status: 'pending',
        joinedAt: null,
        invitedAt: now.toISOString(),
        inviteUrl,
      };
    }

    // Dispara e-mail pelo adaptador EmailProvider desacoplado (nunca bloqueia o convite se não configurado)
    const emailProvider = getEmailProvider();
    let emailDelivered = false;
    let emailProviderUsed = emailProvider.id;
    try {
      const mailRes = await emailProvider.sendEmail({
        to: email,
        subject: `Convite para o workspace ${ws.name} no LiFin OS`,
        text: `${user.displayName} convidou você como ${role.toUpperCase()} no workspace ${ws.name} do LiFin OS. Acesse: ${inviteUrl}`,
        html: `<p><strong>${user.displayName}</strong> convidou você como <strong>${role.toUpperCase()}</strong> no workspace <strong>${ws.name}</strong> do LiFin OS.</p><p><a href="${inviteUrl}">Aceitar convite e acessar</a></p>`,
      });
      emailDelivered = mailRes.ok;
      emailProviderUsed = mailRes.provider;
    } catch {
      emailDelivered = false;
    }

    return NextResponse.json(
      {
        ok: true,
        member: createdMember,
        inviteUrl,
        emailDelivered,
        emailProvider: emailProviderUsed,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[POST /api/workspaces/[id]/invites] Erro:', err);
    return NextResponse.json(
      { error: 'invite_failed', message: 'Não foi possível criar o convite agora.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const targetId = request.nextUrl.searchParams.get('targetId')?.trim() ?? '';
  const targetKind = request.nextUrl.searchParams.get('kind') === 'member' ? 'member' : 'invite';

  if (!isValidUuid(id) || !isValidUuid(targetId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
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
    if (!ws) return NextResponse.json({ error: 'workspace_not_found' }, { status: 404 });

    const [caller] = await db
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, id), eq(workspaceMembers.userId, userId)))
      .limit(1);

    const callerRole: WorkspaceRole | null =
      ws.ownerUserId === userId ? 'owner' : (caller?.role ?? null);
    if (!callerRole || !canManageWorkspaceTeam(callerRole)) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    if (targetKind === 'member') {
      const [member] = await db
        .select()
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.id, targetId), eq(workspaceMembers.workspaceId, id)))
        .limit(1);
      if (!member) return NextResponse.json({ error: 'not_found' }, { status: 404 });
      if (member.role === 'owner' || member.userId === ws.ownerUserId) {
        return NextResponse.json(
          { error: 'cannot_remove_owner', message: 'Não é possível remover o Owner do workspace.' },
          { status: 400 },
        );
      }
      await db.delete(workspaceMembers).where(eq(workspaceMembers.id, targetId));
    } else {
      try {
        await db
          .update(workspaceInvites)
          .set({ status: 'revoked' })
          .where(and(eq(workspaceInvites.id, targetId), eq(workspaceInvites.workspaceId, id)));
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error('[DELETE /api/workspaces/[id]/invites] Erro:', err);
    return NextResponse.json({ error: 'revoke_failed' }, { status: 500 });
  }
}
