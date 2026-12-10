import 'server-only';
import { backendUrl } from './config';
import type { TokenSet } from './session';

/** Backend का जवाब: { success, statusCode, data } या { success:false, message, error }। */
export interface BackendResult {
  status: number;
  body: unknown;
  headers: Headers;
}

export async function callBackend(
  path: string,
  init: {
    method: string;
    accessToken?: string;
    body?: string;
    clientIp?: string | null;
    extraHeaders?: Record<string, string>;
  },
): Promise<Response> {
  const headers: Record<string, string> = { accept: 'application/json', ...(init.extraHeaders ?? {}) };
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (init.accessToken !== undefined) {
    headers.authorization = `Bearer ${init.accessToken}`;
  }
  if (init.clientIp !== undefined && init.clientIp !== null) {
    headers['x-forwarded-for'] = init.clientIp;
  }
  return fetch(`${backendUrl()}${path}`, {
    method: init.method,
    headers: headers,
    body: init.body,
    cache: 'no-store',
    redirect: 'manual',
  });
}

/**
 * Refresh — single flight: एक ही refresh token से एक साथ दो refresh हुए तो backend
 * उसे "चोरी" मानकर पूरा session बंद कर देता है। इसलिए एक refresh token पर एक ही call,
 * बाकी requests उसी का नतीजा लेती हैं (कुछ सेकंड याद रखते हैं)।
 */
const inFlight = new Map<string, Promise<TokenSet | null>>();
const recent = new Map<string, { tokens: TokenSet; until: number }>();

export async function refreshTokens(refreshToken: string): Promise<TokenSet | null> {
  const cached = recent.get(refreshToken);
  if (cached !== undefined && cached.until > Date.now()) {
    return cached.tokens;
  }
  const running = inFlight.get(refreshToken);
  if (running !== undefined) {
    return running;
  }
  const work = (async (): Promise<TokenSet | null> => {
    const response = await callBackend('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refreshToken }),
    });
    if (!response.ok) {
      return null;
    }
    const json = (await response.json()) as { data?: TokenSet };
    if (json.data === undefined) {
      return null;
    }
    recent.set(refreshToken, { tokens: json.data, until: Date.now() + 15_000 });
    for (const [key, value] of recent) {
      if (value.until <= Date.now()) {
        recent.delete(key);
      }
    }
    return json.data;
  })();
  inFlight.set(refreshToken, work);
  try {
    return await work;
  } finally {
    inFlight.delete(refreshToken);
  }
}

/** /auth/me — roles और permissions (हर request पर DB से, backend में)। */
export interface Me {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

export async function fetchMe(accessToken: string): Promise<Me | null> {
  const response = await callBackend('/auth/me', { method: 'GET', accessToken: accessToken });
  if (!response.ok) {
    return null;
  }
  const json = (await response.json()) as { data?: Me };
  return json.data ?? null;
}

/** Admin portal में आने लायक है? (कम से कम एक admin permission)। असली जाँच backend हर API पर करता है। */
export function isAdminUser(me: Me): boolean {
  return me.permissions.length > 0;
}
