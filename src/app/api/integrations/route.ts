import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { integrationConnections, userPreferences } from '@/db/schema';
import { resolveManagedServerConfig } from '@/lib/server/aiConfig';
import { requireSession } from '@/lib/server/auth';
import {
  serializeIntegrationConnection,
  type SafeIntegrationConnectionDto,
} from '@/lib/server/integrationsHelper';

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const [rows, [prefRow]] = await Promise.all([
    db
      .select({
        integrationId: integrationConnections.integrationId,
        providerId: integrationConnections.providerId,
        status: integrationConnections.status,
        accountEmail: integrationConnections.accountEmail,
        requestedScopes: integrationConnections.requestedScopes,
        grantedScopes: integrationConnections.grantedScopes,
        connectedAt: integrationConnections.connectedAt,
        expiresAt: integrationConnections.expiresAt,
        refreshTokenEnc: integrationConnections.refreshTokenEnc,
        lastError: integrationConnections.lastError,
      })
      .from(integrationConnections)
      .where(eq(integrationConnections.userId, auth.session.userId)),
    db
      .select({
        integrationPrefs: userPreferences.integrationPrefs,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, auth.session.userId))
      .limit(1),
  ]);

  const connections: SafeIntegrationConnectionDto[] = rows.map(serializeIntegrationConnection);

  // Se não houver conexão BYOK ativa para IA, reflete o status da IA gerenciada do servidor
  const aiIndex = connections.findIndex((c) => c.integrationId === 'ai');
  const hasConnectedByokAi = aiIndex !== -1 && connections[aiIndex].status === 'connected';
  const rawAiPref =
    prefRow?.integrationPrefs &&
    typeof prefRow.integrationPrefs === 'object' &&
    !Array.isArray(prefRow.integrationPrefs)
      ? ((prefRow.integrationPrefs as Record<string, unknown>).ai as
          | Record<string, unknown>
          | undefined)
      : undefined;
  const aiMode = rawAiPref?.mode === 'byok' ? 'byok' : 'managed';

  if (!hasConnectedByokAi && aiMode === 'managed') {
    const managedServer = resolveManagedServerConfig();
    if (managedServer) {
      const managedAiDto: SafeIntegrationConnectionDto = {
        integrationId: 'ai',
        providerId: managedServer.provider,
        status: 'connected',
        accountEmail: null,
        requestedScopes: ['ai.inference'],
        grantedScopes: ['ai.inference'],
        connectedAt: prefRow?.updatedAt ? prefRow.updatedAt.toISOString() : null,
        expiresAt: null,
        hasRefreshToken: false,
        lastError: null,
      };
      if (aiIndex !== -1) {
        connections[aiIndex] = managedAiDto;
      } else {
        connections.push(managedAiDto);
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      authProvider: auth.session.authProvider,
      connections,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
