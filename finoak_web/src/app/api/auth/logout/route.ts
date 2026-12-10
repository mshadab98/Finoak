import { NextResponse, type NextRequest } from 'next/server';
import { callBackend } from '@/lib/server/backend';
import { isSameOriginMutation } from '@/lib/server/security';
import { clearSessionCookies, REFRESH_COOKIE } from '@/lib/server/session';

/** Logout: backend में refresh token बंद, cookies साफ़। */
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken !== undefined && refreshToken !== '') {
    await callBackend('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: refreshToken }) }).catch(() => undefined);
  }
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookies(response);
  return response;
}
