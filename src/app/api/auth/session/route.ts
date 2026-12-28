import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/server/auth';

export async function GET(request: NextRequest) {
  const session = await getSession(request);
  if (!session) {
    return NextResponse.json(
      { authenticated: false },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      authProvider: session.authProvider,
      expiresAt: session.expiresAt,
      user: session.user,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
