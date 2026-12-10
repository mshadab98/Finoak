import { NextResponse, type NextRequest } from 'next/server';

/**
 * Login नहीं (कोई session cookie नहीं) → /login पर भेजो। सिर्फ UX के लिए;
 * असली authorization backend हर API पर करता है।
 */
export function proxy(request: NextRequest) {
  const hasAccess = request.cookies.has('fx_at');
  const hasSession = request.cookies.has('fx_s');
  if (!hasAccess && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
