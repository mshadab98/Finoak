import type { NextRequest } from 'next/server';
import { forwardToBackend } from '@/lib/server/proxy-call';

/** मैं कौन हूँ (roles, permissions) — sidebar इसी से बनता है। */
export async function GET(request: NextRequest) {
  return forwardToBackend(request, '/auth/me', {});
}
