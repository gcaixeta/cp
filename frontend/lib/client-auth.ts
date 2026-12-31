// Session of the CP's clients (/cliente). Kept apart from the CP's own session in ./auth,
// so that both can be open in the same browser.
import type { LoginResponse } from './auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/v1';
const TOKEN_KEY = 'client_auth_token';

export const CLIENT_LOGIN_PATH = '/cliente/entrar';

export function isClientArea(pathname: string): boolean {
  return pathname === '/cliente' || pathname.startsWith('/cliente/');
}

export function getClientToken(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
}

export function setClientToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clientLogout() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.href = CLIENT_LOGIN_PATH;
}

// Shared by simultaneous calls: the API only renews expired tokens, so a second renewal would be refused
let refreshPromise: Promise<string | null> | null = null;

/** New token, or null when the session can't be renewed. Rejects when the API can't be reached. */
export function refreshClientToken(): Promise<string | null> {
  refreshPromise ??= requestNewToken().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function requestNewToken(): Promise<string | null> {
  const response = await fetch(`${API_BASE_URL}/auth/client/refresh`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Refresh failed with status ${response.status}`);

  const data: LoginResponse = await response.json();
  setClientToken(data.token);
  return data.token;
}
