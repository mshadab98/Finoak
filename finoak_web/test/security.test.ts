import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { clientIp, isSameOriginMutation, resetRateLimits, takeToken } from '@/lib/server/security';

function request(headers: Record<string, string>): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/users/1/block', { method: 'POST', headers: headers });
}

describe('CSRF check', () => {
  it('accepts same origin with the custom header', () => {
    expect(isSameOriginMutation(request({ origin: 'http://localhost:3000', 'x-finoak-csrf': '1' }))).toBe(true);
  });

  it('rejects another origin, a missing origin or a missing header', () => {
    expect(isSameOriginMutation(request({ origin: 'https://evil.example', 'x-finoak-csrf': '1' }))).toBe(false);
    expect(isSameOriginMutation(request({ 'x-finoak-csrf': '1' }))).toBe(false);
    expect(isSameOriginMutation(request({ origin: 'http://localhost:3000' }))).toBe(false);
  });
});

describe('client IP', () => {
  it('takes the first forwarded address and rejects junk', () => {
    expect(clientIp(request({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }))).toBe('203.0.113.9');
    expect(clientIp(request({ 'x-forwarded-for': '<script>' }))).toBeNull();
    expect(clientIp(request({}))).toBeNull();
  });
});

describe('web rate limit', () => {
  beforeEach(() => resetRateLimits());

  it('allows up to the limit, then blocks with retry-after', () => {
    for (let index = 0; index < 3; index++) {
      expect(takeToken('login:1.2.3.4', 3, 60_000).allowed).toBe(true);
    }
    const blocked = takeToken('login:1.2.3.4', 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    // दूसरी key पर असर नहीं
    expect(takeToken('login:5.6.7.8', 3, 60_000).allowed).toBe(true);
  });

  it('opens again after the window', () => {
    expect(takeToken('k', 1, 1).allowed).toBe(true);
    const start = Date.now();
    while (Date.now() - start < 5) {
      // 5ms रुको
    }
    expect(takeToken('k', 1, 1).allowed).toBe(true);
  });
});
