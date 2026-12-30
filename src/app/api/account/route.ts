import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { integrationConnections, users } from '@/db/schema';
import { clearSessionCookie, isRequestSecure, requireSession } from '@/lib/server/auth';
import { decryptSecret, decryptSecretEnvelope } from '@/lib/server/crypto';
import { revokeProviderTokenBestEffort } from '@/lib/server/integrationsHelper';

/**
 * Valida se o texto de confirmação corresponde a "EXCLUIR", "DELETE"
 * ou ao e-mail exato da conta autenticada (case-insensitive).
 */
function isValidAccountDeletionConfirmation(
  confirmation: string | undefined | null,
  accountEmail: string | undefined | null,
): boolean {
  const normalized = (confirmation ?? '').trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === 'excluir' || normalized === 'delete') return true;
  const email = (accountEmail ?? '').trim().toLowerCase();
  return email.length > 0 && normalized === email;
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { userId, user } = auth.session;
  const email = user.email;

  let body: { confirmation?: unknown } = {};
  try {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      body = JSON.parse(raw) as { confirmation?: unknown };
    }
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Corpo da requisição inválido.' },
      { status: 400 },
    );
  }

  const confirmationText =
    typeof body.confirmation === 'string' ? body.confirmation : '';
  if (!isValidAccountDeletionConfirmation(confirmationText, email)) {
    return NextResponse.json(
      {
        error: 'confirmation_required',
        message: 'Confirme digitando EXCLUIR ou o seu e-mail cadastrado.',
      },
      { status: 400 },
    );
  }

  // 1. Revoga tokens OAuth de integrações conectadas (melhor esforço) antes de remover o usuário
  let revokedIntegrations = 0;
  try {
    const connections = await db
      .select()
      .from(integrationConnections)
      .where(eq(integrationConnections.userId, userId));

    const hasEncKey = Boolean(process.env.TOKEN_ENCRYPTION_KEY?.trim());
    for (const conn of connections) {
      if (!hasEncKey) continue;
      if (conn.providerId !== 'google' && conn.providerId !== 'microsoft') continue;
      const aad = `${userId}:${conn.integrationId}`;
      let tokenToRevoke: string | null = null;
      try {
        if (conn.refreshTokenEnc) {
          tokenToRevoke = decryptSecret(conn.refreshTokenEnc, { aad });
        } else if (conn.accessTokenEnc && conn.encryptionIv && conn.encryptionAuthTag) {
          tokenToRevoke = decryptSecretEnvelope(
            {
              version: conn.encryptionKeyVersion,
              iv: conn.encryptionIv,
              authTag: conn.encryptionAuthTag,
              ciphertext: conn.accessTokenEnc,
            },
            { aad },
          );
        }
      } catch {
        tokenToRevoke = null;
      }

      if (tokenToRevoke) {
        const revoked = await revokeProviderTokenBestEffort(conn.providerId, tokenToRevoke);
        if (revoked) revokedIntegrations += 1;
      }
    }
  } catch (err) {
    console.error('[DELETE /api/account] Falha ao revogar tokens de integração:', err);
  }

  // 2. Remove o registro do usuário (ON DELETE CASCADE apaga todas as tabelas vinculadas)
  try {
    await db.delete(users).where(eq(users.id, userId));
  } catch (err) {
    console.error('[DELETE /api/account] Falha ao excluir usuário no PostgreSQL:', err);
    return NextResponse.json(
      {
        error: 'account_delete_failed',
        message: 'Não foi possível excluir a conta neste momento. Tente novamente.',
      },
      { status: 500 },
    );
  }

  // 3. Limpa o cookie httpOnly de sessão
  const response = NextResponse.json(
    {
      ok: true,
      deleted: true,
      revokedIntegrations,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
  clearSessionCookie(response, isRequestSecure(request));
  return response;
}
