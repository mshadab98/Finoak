import 'server-only';

/** Backend का URL — सिर्फ server पर (Rule 02: कोई secret code में नहीं)। */
export function backendUrl(): string {
  const value = process.env.BACKEND_URL;
  if (value === undefined || value === '') {
    return 'http://localhost:4000/api/v1';
  }
  return value.replace(/\/+$/, '');
}

export const isProduction = process.env.NODE_ENV === 'production';
