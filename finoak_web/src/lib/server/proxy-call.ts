import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { callBackend, refreshTokens } from './backend';
import { clientIp } from './security';
import { ACCESS_COOKIE, clearSessionCookies, REFRESH_COOKIE, setSessionCookies, type TokenSet } from './session';

/**
 * Browser → (cookie) → यह server → (Bearer token) → backend।
 * Access token expire हो तो एक बार refresh करके दोबारा कोशिश।
 * Backend हर API पर authentication + permission + rate limit खुद जाँचता है (Rule 10)।
 */
export async function forwardToBackend(
  request: NextRequest,
  backendPath: string,
  options: { body?: string; idempotencyKey?: string | null },
): Promise<NextResponse> {
  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  let refreshed: TokenSet | null = null;

  if ((accessToken === undefined || accessToken === '') && refreshToken !== undefined && refreshToken !== '') {
    refreshed = await refreshTokens(refreshToken);
    if (refreshed !== null) {
      accessToken = refreshed.accessToken;
    }
  }
  if (accessToken === undefined || accessToken === '') {
    const unauthorized = NextResponse.json({ message: 'Please sign in again' }, { status: 401 });
    clearSessionCookies(unauthorized);
    return unauthorized;
  }

  const send = (token: string) => {
    const extra: Record<string, string> = {};
    if (options.idempotencyKey !== undefined && options.idempotencyKey !== null) {
      extra['idempotency-key'] = options.idempotencyKey;
    }
    return callBackend(backendPath, {
      method: request.method,
      accessToken: token,
      body: options.body,
      clientIp: clientIp(request),
      extraHeaders: extra,
    });
  };

  let response = await send(accessToken);
  if (response.status === 401 && refreshed === null && refreshToken !== undefined && refreshToken !== '') {
    refreshed = await refreshTokens(refreshToken);
    if (refreshed !== null) {
      response = await send(refreshed.accessToken);
    }
  }

  const result = await toNextResponse(response);
  if (refreshed !== null) {
    setSessionCookies(result, refreshed);
  }
  if (response.status === 401) {
    clearSessionCookies(result);
  }
  return result;
}

/** Backend का जवाब वैसा ही आगे — JSON या file (KYC document)। */
async function toNextResponse(response: Response): Promise<NextResponse> {
  const contentType = response.headers.get('content-type') ?? '';
  const passHeaders: Record<string, string> = { 'cache-control': 'no-store' };
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter !== null) {
    passHeaders['retry-after'] = retryAfter;
  }
  if (response.status === 204) {
    return new NextResponse(null, { status: 204, headers: passHeaders });
  }
  if (contentType.includes('application/json')) {
    const json: unknown = await response.json();
    return NextResponse.json(json, { status: response.status, headers: passHeaders });
  }
  // File download: सिर्फ type और disposition आगे
  passHeaders['content-type'] = contentType || 'application/octet-stream';
  const disposition = response.headers.get('content-disposition');
  if (disposition !== null) {
    passHeaders['content-disposition'] = disposition;
  }
  passHeaders['x-content-type-options'] = 'nosniff';
  return new NextResponse(response.body, { status: response.status, headers: passHeaders });
}
