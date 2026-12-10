import 'server-only';
import type { NextResponse } from 'next/server';
import { isProduction } from './config';

/**
 * Session cookies — tokens कभी browser के JavaScript तक नहीं जाते:
 *  - httpOnly: JS (और XSS) cookie नहीं पढ़ सकता
 *  - sameSite strict: दूसरी site से request में cookie नहीं जाती (CSRF से बचाव)
 *  - secure: production में सिर्फ HTTPS
 * Refresh token सिर्फ /api पर भेजा जाता है (pages पर नहीं)।
 */
export const ACCESS_COOKIE = 'fx_at';
export const REFRESH_COOKIE = 'fx_rt';
/** सिर्फ निशान कि session है (कोई token नहीं) — pages पर redirect के लिए, क्योंकि refresh cookie सिर्फ /api पर जाती है। */
export const SESSION_MARKER_COOKIE = 'fx_s';

/** Refresh token की उम्र (backend की refresh TTL से ज़्यादा नहीं)। */
const REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export function setSessionCookies(response: NextResponse, tokens: TokenSet): void {
  let accessMaxAge = tokens.expiresIn;
  if (!Number.isFinite(accessMaxAge) || accessMaxAge <= 0) {
    accessMaxAge = 900;
  }
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
    maxAge: accessMaxAge,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api',
    maxAge: REFRESH_MAX_AGE_SECONDS,
  });
  response.cookies.set(SESSION_MARKER_COOKIE, '1', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
    maxAge: REFRESH_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, '', { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/', maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, '', { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/api', maxAge: 0 });
  response.cookies.set(SESSION_MARKER_COOKIE, '', { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/', maxAge: 0 });
}
