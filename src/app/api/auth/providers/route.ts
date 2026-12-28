import { NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { isProviderOAuthConfigured } from '@/lib/server/oauthExchange';

/**
 * Informa ao cliente quais provedores OAuth estão configurados no servidor
 * (apenas booleanos — nunca expõe IDs ou segredos).
 */
export async function GET() {
  const dbReady = isDatabaseConfigured();
  return NextResponse.json(
    {
      providers: {
        google: dbReady && isProviderOAuthConfigured('google'),
        microsoft: dbReady && isProviderOAuthConfigured('microsoft'),
        // Login com Apple desativado na UI por enquanto (backend mantido intacto para ativação futura)
        apple: false,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
