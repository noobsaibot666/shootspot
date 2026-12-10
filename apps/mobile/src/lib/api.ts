import * as SecureStore from 'expo-secure-store';

/** The public API, reachable on Wi-Fi and mobile data alike. */
const PUBLIC_API_URL = 'https://shootspot-api.expose-u.com';
const PRIVATE_HOST = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i;

/**
 * API base URL, inlined at build time. Development builds may point at a LAN address; release
 * builds never do: a home-network address only works on that Wi-Fi and shows "You're offline"
 * everywhere else (build 21 shipped with one), so a release build falls back to the public API.
 */
const configured = process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ ? 'http://127.0.0.1:4000' : '');
export const API_URL = (
  !__DEV__ && (!configured || PRIVATE_HOST.test(configured)) ? PUBLIC_API_URL : configured
).replace(/\/$/, '');

/** The app identifies itself to the auth endpoints with its scheme (native apps send no Origin). */
const APP_HEADERS = { 'expo-origin': 'shootspot://' };
const TOKEN_KEY = 'shootspot.session';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export async function loadToken(): Promise<string | null> {
  token = await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function saveToken(value: string | null) {
  token = value;
  if (value) await SecureStore.setItemAsync(TOKEN_KEY, value);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/** JSON request to the member API (bearer token only, D-23). */
export async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (res.status === 401 && token) {
    await saveToken(null);
    onUnauthorized?.();
  }
  if (!res.ok) {
    let code = `http_${res.status}`;
    try {
      code = ((await res.json()) as { error?: string }).error ?? code;
    } catch {}
    throw new ApiError(res.status, code);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

async function authErrorCode(res: Response, fallback: string): Promise<string> {
  if (res.status === 429) return 'rate_limited';
  if (res.status === 403) return 'forbidden';
  if (res.status >= 500) return 'server_error';
  try {
    const body = (await res.json()) as { code?: string; error?: string };
    const code = body.code ?? body.error ?? '';
    if (res.status === 422 || code.startsWith('USER_ALREADY_EXISTS')) return 'account_exists';
    if (code === 'INVALID_EMAIL') return 'invalid_email';
    if (code === 'PASSWORD_TOO_SHORT' || code === 'PASSWORD_TOO_LONG')
      return 'invalid_password_length';
    if (code === 'INVALID_EMAIL_OR_PASSWORD') return 'invalid_password';
  } catch {}
  return res.status === 422 ? 'account_exists' : fallback;
}

/** Email and password (D-43); the email code is for a forgotten password and older accounts. */
export const auth = {
  async signUp(email: string, password: string) {
    const fallbackName = email.split('@')[0]?.trim().slice(0, 60) || 'Member';
    const res = await fetch(`${API_URL}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...APP_HEADERS },
      body: JSON.stringify({ email, password, name: fallbackName }),
    }).catch(() => null);
    if (!res) throw new ApiError(0, 'offline');
    const issued = res.headers.get('set-auth-token');
    if (!res.ok || !issued)
      throw new ApiError(res.status, await authErrorCode(res, 'sign_up_failed'));
    await saveToken(issued);
  },
  async signInWithPassword(email: string, password: string) {
    const res = await fetch(`${API_URL}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...APP_HEADERS },
      body: JSON.stringify({ email, password }),
    }).catch(() => null);
    if (!res) throw new ApiError(0, 'offline');
    const issued = res.headers.get('set-auth-token');
    if (!res.ok || !issued)
      throw new ApiError(res.status, await authErrorCode(res, 'invalid_password'));
    await saveToken(issued);
  },
  async sendCode(email: string) {
    const res = await fetch(`${API_URL}/api/auth/email-otp/send-verification-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...APP_HEADERS },
      body: JSON.stringify({ email, type: 'sign-in' }),
    }).catch(() => null);
    if (!res) throw new ApiError(0, 'offline');
    if (!res.ok)
      throw new ApiError(res.status, res.status === 429 ? 'rate_limited' : 'send_failed');
  },
  async verifyCode(email: string, otp: string) {
    const res = await fetch(`${API_URL}/api/auth/sign-in/email-otp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...APP_HEADERS },
      body: JSON.stringify({ email, otp }),
    }).catch(() => null);
    if (!res) throw new ApiError(0, 'offline');
    const issued = res.headers.get('set-auth-token');
    if (!res.ok || !issued)
      throw new ApiError(res.status, res.status === 429 ? 'rate_limited' : 'invalid_code');
    await saveToken(issued);
  },
  async signOut() {
    if (token) {
      await fetch(`${API_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          ...APP_HEADERS,
        },
        body: '{}',
      }).catch(() => {});
    }
    await saveToken(null);
  },
};
