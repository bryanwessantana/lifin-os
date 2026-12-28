import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { integrationConnections } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { decryptSecret, decryptSecretEnvelope } from '@/lib/server/crypto';
import { revokeProviderTokenBestEffort } from '@/lib/server/integrationsHelper';
import type { IntegrationId } from '@/types/settings';

const VALID_INTEGRATIONS = new Set<IntegrationId>(['calendar', 'email', 'reminders', 'ai']);

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ integrationId: string }> },
) {
  const { integrationId: rawId } = await ctx.params;
  if (!VALID_INTEGRATIONS.has(rawId as IntegrationId)) {
    return NextResponse.json(
      { error: 'unknown_integration', message: 'Integração desconhecida.' },
      { status: 404 },
    );
  }
  const integrationId = rawId as IntegrationId;

  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  const [existing] = await db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.userId, userId),
        eq(integrationConnections.integrationId, integrationId),
      ),
    )
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { ok: true, integrationId, status: 'revoked', providerRevoked: false },
      { status: 200 },
    );
  }

  // Tenta revogar o refresh_token (ou access_token) no provedor antes de limpar no banco
  let providerRevoked = false;
  const aad = `${userId}:${integrationId}`;
  if (process.env.TOKEN_ENCRYPTION_KEY?.trim()) {
    let tokenToRevoke: string | null = null;
    try {
      if (existing.refreshTokenEnc) {
        tokenToRevoke = decryptSecret(existing.refreshTokenEnc, { aad });
      } else if (existing.accessTokenEnc && existing.encryptionIv && existing.encryptionAuthTag) {
        tokenToRevoke = decryptSecretEnvelope(
          {
            version: existing.encryptionKeyVersion,
            iv: existing.encryptionIv,
            authTag: existing.encryptionAuthTag,
            ciphertext: existing.accessTokenEnc,
          },
          { aad },
        );
      }
    } catch {
      tokenToRevoke = null;
    }

    if (tokenToRevoke) {
      providerRevoked = await revokeProviderTokenBestEffort(existing.providerId, tokenToRevoke);
    }
  }

  const now = new Date();
  await db
    .update(integrationConnections)
    .set({
      status: 'revoked',
      requestedScopes: [],
      grantedScopes: [],
      accessTokenEnc: null,
      refreshTokenEnc: null,
      encryptionIv: null,
      encryptionAuthTag: null,
      expiresAt: null,
      revokedAt: now,
      lastError: null,
      updatedAt: now,
    })
    .where(eq(integrationConnections.id, existing.id));

  return NextResponse.json(
    {
      ok: true,
      integrationId,
      status: 'revoked',
      providerRevoked,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
