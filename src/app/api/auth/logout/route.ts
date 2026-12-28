import { NextResponse, type NextRequest } from 'next/server';
import { revokeSession } from '@/lib/server/auth';

export async function POST(request: NextRequest) {
  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );

  await revokeSession(response, request);
  return response;
}
