/**
 * Lightweight, robust API client using native fetch.
 * Automatically manages CSRF tokens and session cookies.
 */

const rawApiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const isVercelDeployment =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');
// Route API requests through Vercel's same-origin /api/* rewrite so CSRF and session cookies stay first-party.
export const API_BASE = isVercelDeployment ? '' : rawApiBase;

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : null;
}

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  let token = forceRefresh ? null : getCookie('csrftoken');
  if (!token) {
    try {
      const resp = await fetch(`${API_BASE}/api/auth/csrf/`, { credentials: 'include' });
      if (resp.ok) {
        const data = await resp.json();
        token = data.csrfToken || getCookie('csrftoken') || null;
      }
    } catch {
      // ignore
    }
  }
  return token || '';
}

/** A failed request, with messages that are safe to show to the person using the portal. */
export class ApiError extends Error {
  readonly status: number;
  /** Messages per form field, when the server reports them. */
  readonly fields: Record<string, string>;

  constructor(message: string, status: number, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

function fallbackMessage(status: number): string {
  if (status === 401) return 'Your session has ended. Sign in again to continue.';
  if (status === 403) return 'Your account does not have access to this.';
  if (status === 404) return 'This record could not be found.';
  if (status >= 500) return 'The server could not complete this request. Try again in a moment.';
  return 'The request could not be completed.';
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  _isRetry?: boolean;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  let url = endpoint.startsWith('http://') || endpoint.startsWith('https://')
    ? endpoint
    : `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  if (options.params) {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        searchParams.append(k, String(v));
      }
    });
    const qs = searchParams.toString();
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
    }
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const method = (options.method || 'GET').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['Content-Type'] = 'application/json';
    const csrfToken = await getCsrfToken(options._isRetry);
    if (csrfToken) {
      headers['X-CSRFToken'] = csrfToken;
    }
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, method, headers, credentials: 'include' });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    throw new ApiError('The server could not be reached. Check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  // The web host answered instead of the portal: the service behind it is switched off or restarting.
  const isHostFailure =
    [502, 503, 504].includes(response.status) ||
    response.headers.get('x-render-routing') === 'no-server' ||
    response.headers.get('x-railway-fallback') === 'true';
  if (isHostFailure) {
    throw new ApiError('The hostel service is offline at the moment. Try again in a minute.', response.status);
  }

  const data = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    // Django answers a stale CSRF token with an HTML page; the API's own refusals are JSON.
    const isCsrfFailure =
      response.status === 403 && !isJson && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    if (isCsrfFailure && !options._isRetry) {
      return apiClient<T>(endpoint, { ...options, _isRetry: true });
    }

    const payload = (isJson && data && typeof data === 'object' ? data : {}) as {
      error?: string;
      errors?: Record<string, string[] | string>;
    };
    const fields = Object.fromEntries(
      Object.entries(payload.errors ?? {})
        .map(([name, messages]) => [name, [messages].flat().filter(Boolean).join(' ')])
        .filter(([, message]) => message),
    );
    const message = Object.values(fields).join(' ') || payload.error || fallbackMessage(response.status);
    throw new ApiError(message, response.status, fields);
  }

  return data as T;
}
