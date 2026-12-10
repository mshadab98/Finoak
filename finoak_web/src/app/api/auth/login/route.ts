import { NextResponse, type NextRequest } from 'next/server';
import { callBackend, fetchMe, isAdminUser } from '@/lib/server/backend';
import { clientIp, isSameOriginMutation, takeToken } from '@/lib/server/security';
import { clearSessionCookies, setSessionCookies, type TokenSet } from '@/lib/server/session';

/**
 * Admin login: backend से tokens लो → सिर्फ admin permission वाले user को अंदर आने दो →
 * tokens httpOnly cookies में (browser JS को कभी नहीं)।
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  const ip = clientIp(request) ?? 'local';
  // Web server की अपनी limit: एक IP से 10 login/मिनट (backend 5/मिनट भी लगाता है)
  const limit = takeToken(`login:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { message: 'Too many login attempts, try again shortly' },
      { status: 429, headers: { 'retry-after': String(limit.retryAfterSeconds) } },
    );
  }

  let input: { email?: unknown; password?: unknown; mfaCode?: unknown };
  try {
    input = (await request.json()) as typeof input;
  } catch {
    return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
  }
  if (typeof input.email !== 'string' || typeof input.password !== 'string') {
    return NextResponse.json({ message: 'Email and password are required' }, { status: 400 });
  }
  const body: Record<string, string> = { email: input.email, password: input.password };
  if (typeof input.mfaCode === 'string' && input.mfaCode !== '') {
    body.mfaCode = input.mfaCode;
  }

  const response = await callBackend('/auth/login', {
    method: 'POST',
    body: JSON.stringify(body),
    clientIp: clientIp(request),
  });
  const json = (await response.json().catch(() => ({}))) as { data?: TokenSet; message?: unknown; error?: unknown };
  if (!response.ok || json.data === undefined) {
    const text = JSON.stringify(json).toLowerCase();
    const mfaRequired = response.status === 401 && text.includes('mfa');
    let message = 'Invalid email or password';
    if (mfaRequired) {
      message = 'Enter the 6-digit code from your authenticator app';
    } else if (response.status === 429) {
      message = 'Too many login attempts, try again shortly';
    } else if (typeof json.message === 'string' && response.status !== 401) {
      message = json.message;
    }
    return NextResponse.json({ message: message, mfaRequired: mfaRequired }, { status: response.status });
  }

  const me = await fetchMe(json.data.accessToken);
  if (me === null || !isAdminUser(me)) {
    // Customer को admin portal का session नहीं — token तुरंत बंद
    await callBackend('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: json.data.refreshToken }) });
    const denied = NextResponse.json({ message: 'This portal is only for admin staff' }, { status: 403 });
    clearSessionCookies(denied);
    return denied;
  }

  const ok = NextResponse.json({ data: me });
  setSessionCookies(ok, json.data);
  return ok;
}
