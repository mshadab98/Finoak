/**
 * Browser से अपने web server (/api/...) तक — token कभी JS में नहीं, cookie अपने-आप जाती है।
 */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function messageOf(body: unknown, status: number): string {
  if (body !== null && typeof body === 'object') {
    const record = body as { message?: unknown };
    if (typeof record.message === 'string') {
      return record.message;
    }
    if (Array.isArray(record.message)) {
      return record.message.filter((item) => typeof item === 'string').join(', ');
    }
  }
  if (status === 429) {
    return 'Too many requests — please wait a moment and try again';
  }
  if (status === 403) {
    return 'You do not have permission for this action';
  }
  return `Request failed (${status})`;
}

async function request<T>(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') {
    headers['x-finoak-csrf'] = '1';
    headers['content-type'] = 'application/json';
  }
  if (idempotencyKey !== undefined) {
    headers['idempotency-key'] = idempotencyKey;
  }
  const response = await fetch(path, {
    method: method,
    headers: headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (response.status === 401 && typeof window !== 'undefined' && !path.startsWith('/api/auth/login')) {
    // पूरा reload जानबूझकर: पुराना admin data memory से साफ़ हो जाए
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login?expired=1');
    throw new ApiError(401, 'Please sign in again');
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, messageOf(json, response.status));
  }
  if (json !== null && typeof json === 'object' && 'data' in json) {
    return (json as { data: T }).data;
  }
  return json as T;
}

/** /api/admin/... के लिए छोटे helpers। */
export const adminApi = {
  get: <T>(path: string, query?: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    if (query !== undefined) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') {
          params.set(key, String(value));
        }
      }
    }
    const search = params.toString();
    return request<T>('GET', `/api/admin/${path}${search === '' ? '' : `?${search}`}`);
  },
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>('POST', `/api/admin/${path}`, body ?? {}, idempotencyKey),
  put: <T>(path: string) => request<T>('PUT', `/api/admin/${path}`, {}),
  delete: <T>(path: string) => request<T>('DELETE', `/api/admin/${path}`),
};

export const authApi = {
  login: (email: string, password: string, mfaCode?: string) =>
    request<Me>('POST', '/api/auth/login', { email: email, password: password, mfaCode: mfaCode }),
  logout: () => request<void>('POST', '/api/auth/logout', {}),
  me: () => request<Me>('GET', '/api/auth/me'),
};

export interface Me {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

/** हर पैसे वाले action के लिए नई key (एक dialog = एक key, retry पर वही)। */
export function newIdempotencyKey(): string {
  return `web-${crypto.randomUUID()}`;
}
