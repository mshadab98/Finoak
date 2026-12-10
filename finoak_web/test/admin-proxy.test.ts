import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, POST } from '@/app/api/admin/[...path]/route';

/** Backend fetch को नकली बनाकर देखो कि proxy क्या भेजता है। */
function mockBackend(status = 200, body: unknown = { success: true, data: { ok: true } }) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: url, init: init });
      return new Response(JSON.stringify(body), { status: status, headers: { 'content-type': 'application/json' } });
    }),
  );
  return calls;
}

function req(path: string, method: string, headers: Record<string, string> = {}, body?: string) {
  return new NextRequest(`http://localhost:3000/api/admin/${path}`, {
    method: method,
    headers: { cookie: 'fx_at=access-token-1; fx_rt=refresh-1', ...headers },
    body: body,
  });
}

const ctx = (path: string[]) => ({ params: Promise.resolve({ path: path }) });
const sameOrigin = { origin: 'http://localhost:3000', 'x-finoak-csrf': '1' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/api/admin proxy', () => {
  it('forwards GET to backend /admin with the bearer token from the cookie', async () => {
    const calls = mockBackend();
    const response = await GET(req('users?limit=5', 'GET'), ctx(['users']));
    expect(response.status).toBe(200);
    expect(calls[0].url).toBe('http://localhost:4000/api/v1/admin/users?limit=5');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer access-token-1');
    // refresh token कभी backend की admin call में नहीं जाता
    expect(JSON.stringify(calls[0].init)).not.toContain('refresh-1');
  });

  it('blocks path tricks (traversal, odd characters)', async () => {
    const calls = mockBackend();
    expect((await GET(req('x', 'GET'), ctx(['..', 'auth', 'me']))).status).toBe(404);
    expect((await GET(req('x', 'GET'), ctx(['users%2F..']))).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('rejects mutations without the CSRF header or from another origin', async () => {
    const calls = mockBackend();
    expect((await POST(req('users/1/block', 'POST', {}, '{}'), ctx(['users', 'u1', 'block']))).status).toBe(403);
    expect((await POST(req('users/1/block', 'POST', { origin: 'https://evil.example', 'x-finoak-csrf': '1' }, '{}'), ctx(['users', 'u1', 'block']))).status).toBe(403);
    expect((await DELETE(req('users/1/roles/ADMIN', 'DELETE'), ctx(['users', 'u1', 'roles', 'ADMIN']))).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('forwards a valid Idempotency-Key and rejects a malformed one', async () => {
    const calls = mockBackend(201);
    const ok = await POST(
      req('transactions/t1/reversals', 'POST', { ...sameOrigin, 'idempotency-key': 'web-abcdef12' }, '{"reason":"wrong payee"}'),
      ctx(['transactions', 't1', 'reversals']),
    );
    expect(ok.status).toBe(201);
    expect((calls[0].init.headers as Record<string, string>)['idempotency-key']).toBe('web-abcdef12');

    const bad = await POST(
      req('transactions/t1/reversals', 'POST', { ...sameOrigin, 'idempotency-key': 'bad key!' }, '{}'),
      ctx(['transactions', 't1', 'reversals']),
    );
    expect(bad.status).toBe(400);
  });

  it('rejects oversized bodies', async () => {
    mockBackend();
    const big = JSON.stringify({ reason: 'x'.repeat(70 * 1024) });
    const response = await POST(req('kyc/requests/1/reject', 'POST', sameOrigin, big), ctx(['kyc', 'requests', 'r1', 'reject']));
    expect(response.status).toBe(413);
  });

  it('passes backend rate limits (429 + retry-after) through', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ success: false, message: 'Too Many Requests' }), { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '42' } })),
    );
    const response = await GET(req('roles', 'GET'), ctx(['roles']));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('42');
  });

  it('no session → 401 without calling the backend', async () => {
    const calls = mockBackend();
    const response = await GET(new NextRequest('http://localhost:3000/api/admin/roles'), ctx(['roles']));
    expect(response.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('expired access token → one refresh, retry, new cookies set', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push(url);
        const headers = init.headers as Record<string, string>;
        if (url.endsWith('/auth/refresh')) {
          return new Response(JSON.stringify({ data: { accessToken: 'new-access', refreshToken: 'new-refresh', expiresIn: 900 } }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (headers.authorization === 'Bearer new-access') {
          return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401, headers: { 'content-type': 'application/json' } });
      }),
    );
    const response = await GET(
      new NextRequest('http://localhost:3000/api/admin/roles', { headers: { cookie: 'fx_at=old; fx_rt=refresh-xyz' } }),
      ctx(['roles']),
    );
    expect(response.status).toBe(200);
    expect(calls.filter((url) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    const cookies = response.headers.getSetCookie().join('\n');
    expect(cookies).toContain('fx_at=new-access');
    expect(cookies).toContain('HttpOnly');
    expect(cookies.toLowerCase()).toContain('samesite=strict');
  });
});
