import { eq, inArray } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { workspaceMembers, workspaces } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  createDefaultPersonalWorkspace,
  normalizeTaxDocument,
  slugifyWorkspaceName,
  type WorkspaceSummary,
} from '@/lib/workspaces';

function isMissingTableError(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === '42P01' || code === '42703';
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { userId, user } = auth.session;
  const defaultPersonal = createDefaultPersonalWorkspace(user.displayName);

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: true, workspaces: [defaultPersonal] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const memberships = await db
      .select({
        workspaceId: workspaceMembers.workspaceId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.userId, userId));

    const ownedRows = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.ownerUserId, userId));

    const memberWorkspaceIds = memberships.map((m) => m.workspaceId);
    const extraWorkspaceIds = memberWorkspaceIds.filter(
      (id) => !ownedRows.some((w) => w.id === id),
    );

    const memberOnlyRows =
      extraWorkspaceIds.length > 0
        ? await db
            .select()
            .from(workspaces)
            .where(inArray(workspaces.id, extraWorkspaceIds))
        : [];

    const allWs = [...ownedRows, ...memberOnlyRows];
    const allIds = allWs.map((w) => w.id);

    const countRows =
      allIds.length > 0
        ? await db
            .select({ workspaceId: workspaceMembers.workspaceId })
            .from(workspaceMembers)
            .where(inArray(workspaceMembers.workspaceId, allIds))
        : [];

    const countsByWs = new Map<string, number>();
    for (const row of countRows) {
      countsByWs.set(row.workspaceId, (countsByWs.get(row.workspaceId) ?? 0) + 1);
    }

    const roleByWs = new Map(memberships.map((m) => [m.workspaceId, m.role]));

    const mapped: WorkspaceSummary[] = allWs.map((ws) => ({
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      type: ws.type,
      taxDocument: ws.taxDocument ?? null,
      currency: ws.currency,
      seatLimit: ws.seatLimit,
      role: ws.ownerUserId === userId ? 'owner' : (roleByWs.get(ws.id) ?? 'member'),
      memberCount: Math.max(1, countsByWs.get(ws.id) ?? 1),
      createdAt: ws.createdAt.toISOString(),
    }));

    const hasPersonal = mapped.some((w) => w.type === 'personal');
    const result = hasPersonal ? mapped : [defaultPersonal, ...mapped];

    return NextResponse.json(
      { ok: true, workspaces: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      console.warn('[GET /api/workspaces] Tabelas workspaces ainda não aplicadas no Neon.');
      return NextResponse.json(
        { ok: true, workspaces: [defaultPersonal], schemaPending: true },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[GET /api/workspaces] Erro ao listar workspaces:', err);
    return NextResponse.json(
      { error: 'workspaces_fetch_failed', message: 'Não foi possível carregar os workspaces.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'database_not_configured', message: 'Banco de dados indisponível.' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Payload JSON inválido.' },
      { status: 400 },
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'invalid_payload', message: 'Dados inválidos.' }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const rawName = typeof record.name === 'string' ? record.name.trim() : '';
  if (rawName.length < 2 || rawName.length > 120) {
    return NextResponse.json(
      { error: 'invalid_name', message: 'Informe um nome de empresa entre 2 e 120 caracteres.' },
      { status: 400 },
    );
  }

  const rawDoc = typeof record.taxDocument === 'string' ? record.taxDocument.trim() : '';
  let taxDocument: string | null = null;
  if (rawDoc) {
    const normalized = normalizeTaxDocument(rawDoc);
    if (!normalized) {
      return NextResponse.json(
        { error: 'invalid_tax_document', message: 'CNPJ inválido. Informe os 14 dígitos (ou deixe em branco).' },
        { status: 400 },
      );
    }
    taxDocument = normalized;
  }

  const rawSeatLimit = Number(record.seatLimit);
  const seatLimit =
    Number.isFinite(rawSeatLimit) && rawSeatLimit >= 1 && rawSeatLimit <= 250
      ? Math.round(rawSeatLimit)
      : 10;

  const { userId, user } = auth.session;
  const suffix = randomBytes(3).toString('hex');
  const slug = slugifyWorkspaceName(rawName, suffix);

  try {
    const [created] = await db
      .insert(workspaces)
      .values({
        ownerUserId: userId,
        name: rawName,
        slug,
        type: 'business',
        taxDocument,
        currency: 'BRL',
        seatLimit,
      })
      .returning();

    await db
      .insert(workspaceMembers)
      .values({
        workspaceId: created.id,
        userId,
        role: 'owner',
        invitedEmail: user.email,
      })
      .onConflictDoNothing();

    const dto: WorkspaceSummary = {
      id: created.id,
      name: created.name,
      slug: created.slug,
      type: created.type,
      taxDocument: created.taxDocument ?? null,
      currency: created.currency,
      seatLimit: created.seatLimit,
      role: 'owner',
      memberCount: 1,
      createdAt: created.createdAt.toISOString(),
    };

    return NextResponse.json(
      { ok: true, workspace: dto },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      return NextResponse.json(
        {
          error: 'schema_migration_required',
          message:
            'As tabelas de Multi-Workspace ainda não foram aplicadas no banco Neon. Execute `npm run db:push`.',
        },
        { status: 503 },
      );
    }
    console.error('[POST /api/workspaces] Erro ao criar workspace:', err);
    return NextResponse.json(
      { error: 'workspace_create_failed', message: 'Não foi possível criar o workspace agora.' },
      { status: 500 },
    );
  }
}
