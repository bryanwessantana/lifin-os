import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { bankConnections } from '@/db/schema';
import {
  SUPPORTED_OPEN_FINANCE_INSTITUTIONS,
  openFinanceStubAdapter,
} from '@/lib/providers/banking';
import { requireSession } from '@/lib/server/auth';
import { isValidUuid } from '@/lib/server/dataValidation';

export interface SafeBankConnectionDto {
  id: string;
  institutionCode: string;
  institutionName: string;
  workspaceId: string | null;
  syncSource: 'open_finance' | 'ofx_import' | 'manual';
  status: 'pending' | 'connected' | 'syncing' | 'error' | 'revoked';
  accountMask: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

function isMissingTableError(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === '42P01' || code === '42703';
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const openFinanceConfigured = openFinanceStubAdapter.isConfigured();

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        ok: true,
        openFinanceConfigured,
        institutions: SUPPORTED_OPEN_FINANCE_INSTITUTIONS,
        connections: [] as SafeBankConnectionDto[],
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const rows = await db
      .select({
        id: bankConnections.id,
        institutionCode: bankConnections.institutionCode,
        institutionName: bankConnections.institutionName,
        workspaceId: bankConnections.workspaceId,
        syncSource: bankConnections.syncSource,
        status: bankConnections.status,
        accountMask: bankConnections.accountMask,
        lastSyncedAt: bankConnections.lastSyncedAt,
        createdAt: bankConnections.createdAt,
      })
      .from(bankConnections)
      .where(eq(bankConnections.userId, auth.session.userId));

    const connections: SafeBankConnectionDto[] = rows.map((r) => ({
      id: r.id,
      institutionCode: r.institutionCode,
      institutionName: r.institutionName,
      workspaceId: r.workspaceId ?? null,
      syncSource: r.syncSource,
      status: r.status,
      accountMask: r.accountMask ?? null,
      lastSyncedAt: r.lastSyncedAt ? r.lastSyncedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));

    return NextResponse.json(
      {
        ok: true,
        openFinanceConfigured,
        institutions: SUPPORTED_OPEN_FINANCE_INSTITUTIONS,
        connections,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      return NextResponse.json(
        {
          ok: true,
          openFinanceConfigured,
          schemaPending: true,
          institutions: SUPPORTED_OPEN_FINANCE_INSTITUTIONS,
          connections: [] as SafeBankConnectionDto[],
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[GET /api/banks/connections] Erro:', err);
    return NextResponse.json(
      { error: 'bank_connections_fetch_failed', message: 'Não foi possível carregar as conexões bancárias.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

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
  const code = typeof record.institutionCode === 'string' ? record.institutionCode.trim().toLowerCase() : '';
  const institution = SUPPORTED_OPEN_FINANCE_INSTITUTIONS.find((i) => i.id === code);
  if (!institution) {
    return NextResponse.json(
      { error: 'invalid_institution', message: 'Instituição bancária não reconhecida.' },
      { status: 400 },
    );
  }

  const rawWorkspaceId = typeof record.workspaceId === 'string' ? record.workspaceId.trim() : '';
  const workspaceId = isValidUuid(rawWorkspaceId) ? rawWorkspaceId : null;

  const stubNotice = await openFinanceStubAdapter.syncTransactions({
    userId: auth.session.userId,
    connectionId: institution.id,
  });
  const noticeMessage = stubNotice.ok
    ? 'Conexão sincronizada.'
    : stubNotice.message;

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'database_not_configured', message: noticeMessage },
      { status: 503 },
    );
  }

  try {
    const existing = await db
      .select({ id: bankConnections.id })
      .from(bankConnections)
      .where(
        and(
          eq(bankConnections.userId, auth.session.userId),
          eq(bankConnections.institutionCode, institution.id),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(bankConnections)
        .set({
          status: 'pending',
          workspaceId,
          updatedAt: new Date(),
        })
        .where(eq(bankConnections.id, existing[0].id))
        .returning();

      return NextResponse.json(
        {
          ok: true,
          connection: {
            id: updated.id,
            institutionCode: updated.institutionCode,
            institutionName: updated.institutionName,
            workspaceId: updated.workspaceId ?? null,
            syncSource: updated.syncSource,
            status: updated.status,
            accountMask: updated.accountMask ?? null,
            lastSyncedAt: updated.lastSyncedAt ? updated.lastSyncedAt.toISOString() : null,
            createdAt: updated.createdAt.toISOString(),
          } satisfies SafeBankConnectionDto,
          notice: noticeMessage,
        },
        { status: 200 },
      );
    }

    const [created] = await db
      .insert(bankConnections)
      .values({
        userId: auth.session.userId,
        workspaceId,
        institutionCode: institution.id,
        institutionName: institution.name,
        syncSource: 'open_finance',
        status: 'pending',
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        connection: {
          id: created.id,
          institutionCode: created.institutionCode,
          institutionName: created.institutionName,
          workspaceId: created.workspaceId ?? null,
          syncSource: created.syncSource,
          status: created.status,
          accountMask: created.accountMask ?? null,
          lastSyncedAt: null,
          createdAt: created.createdAt.toISOString(),
        } satisfies SafeBankConnectionDto,
        notice: noticeMessage,
      },
      { status: 201 },
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      return NextResponse.json(
        {
          error: 'schema_migration_required',
          message:
            'A tabela bank_connections ainda não foi aplicada no Neon (execute `npm run db:push`). Enquanto isso, você já pode importar extratos OFX/CSV acima.',
        },
        { status: 503 },
      );
    }
    console.error('[POST /api/banks/connections] Erro:', err);
    return NextResponse.json(
      { error: 'bank_connection_create_failed', message: 'Não foi possível preparar a conexão bancária.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const id = request.nextUrl.searchParams.get('id')?.trim() ?? '';
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'database_not_configured' }, { status: 503 });
  }

  try {
    await db
      .delete(bankConnections)
      .where(
        and(
          eq(bankConnections.id, id),
          eq(bankConnections.userId, auth.session.userId),
        ),
      );
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error('[DELETE /api/banks/connections] Erro:', err);
    return NextResponse.json({ error: 'bank_connection_delete_failed' }, { status: 500 });
  }
}
