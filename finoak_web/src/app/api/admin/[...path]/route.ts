import { NextResponse, type NextRequest } from 'next/server';
import { forwardToBackend } from '@/lib/server/proxy-call';
import { isSameOriginMutation } from '@/lib/server/security';

/**
 * /api/admin/... → backend /api/v1/admin/...
 * सिर्फ admin paths, सिर्फ सुरक्षित अक्षर (path traversal नहीं), body max 64 KB।
 */
const SEGMENT = /^[A-Za-z0-9_-]{1,100}$/;
const MAX_BODY_BYTES = 64 * 1024;

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  for (const segment of path) {
    if (!SEGMENT.test(segment)) {
      return NextResponse.json({ message: 'Not found' }, { status: 404 });
    }
  }
  const query = request.nextUrl.search;
  if (query.length > 2000) {
    return NextResponse.json({ message: 'Query too long' }, { status: 414 });
  }
  const backendPath = `/admin/${path.join('/')}${query}`;

  let body: string | undefined;
  if (request.method !== 'GET') {
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json({ message: 'Request too large' }, { status: 413 });
    }
    if (text !== '') {
      body = text;
    } else if (request.method === 'POST') {
      body = '{}';
    }
  }

  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey !== null && !/^[A-Za-z0-9_-]{8,100}$/.test(idempotencyKey)) {
    return NextResponse.json({ message: 'Invalid Idempotency-Key' }, { status: 400 });
  }
  return forwardToBackend(request, backendPath, { body: body, idempotencyKey: idempotencyKey });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
