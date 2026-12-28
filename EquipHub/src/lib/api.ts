import { auth } from './firebase.ts';

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const isSupabaseDesktop = () => typeof window !== 'undefined' && window.location.protocol === 'equiphub:';

export async function resolveAuthToken(): Promise<string | null> {
  if (isSupabaseDesktop()) return null;
  if (memorySessionToken) {
    return memorySessionToken;
  }
  await auth.authStateReady();
  if (auth.currentUser) {
    return await auth.currentUser.getIdToken();
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireToken = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (requireToken) {
    const token = await resolveAuthToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...options, headers, credentials: 'same-origin' });
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ApiError(response.ok ? 502 : response.status, 'The server did not return JSON. Check the EquipHub API deployment.');
    }
  }

  if (!response.ok) {
    const message =
      typeof parsed['error'] === 'string'
        ? parsed['error']
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return parsed as T;
}
