import 'server-only';
import type { NextRequest } from 'next/server';

/**
 * CSRF की दूसरी दीवार (पहली: sameSite=strict cookies)।
 * बदलाव वाली request (POST/PUT/DELETE) तभी मानी जाती है जब:
 *  - Origin header इसी site का हो, और
 *  - custom header "x-finoak-csrf: 1" हो (दूसरी site बिना CORS permission के ये नहीं भेज सकती)
 */
export function isSameOriginMutation(request: NextRequest): boolean {
  if (request.headers.get('x-finoak-csrf') !== '1') {
    return false;
  }
  const origin = request.headers.get('origin');
  if (origin === null) {
    return false;
  }
  return origin === request.nextUrl.origin;
}

/** Client IP: सिर्फ पहला X-Forwarded-For (भरोसेमंद proxy के पीछे) — backend को आगे भेजने के लिए। */
export function clientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded !== null && forwarded.trim() !== '') {
    const first = forwarded.split(',')[0].trim();
    if (/^[0-9a-fA-F:.]{2,45}$/.test(first)) {
      return first;
    }
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp !== null && /^[0-9a-fA-F:.]{2,45}$/.test(realIp)) {
    return realIp;
  }
  return null;
}

/**
 * Web server पर अपनी छोटी rate limit (backend की limit के ऊपर, extra सुरक्षा)।
 * In-memory: एक process के लिए। Key = IP या user।
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function takeToken(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (bucket === undefined || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      // पुराने buckets हटाओ ताकि memory न बढ़े
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= now) {
          buckets.delete(bucketKey);
        }
      }
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count = bucket.count + 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Test के लिए: सारे buckets खाली। */
export function resetRateLimits(): void {
  buckets.clear();
}
