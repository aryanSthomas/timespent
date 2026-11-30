// utils/api.ts
// Typed API client for the TimeSpent backend.
// All requests attach the stored JWT and surface meaningful errors.

import { getSettings } from './storage';
import type { AuthLoginResponse, SyncRequest, SyncResponse } from './types';

// ---------------------------------------------------------------------------
// Low-level fetch wrapper
// ---------------------------------------------------------------------------

class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  jwt?: string | null,
): Promise<T> {
  const settings = await getSettings();
  const base = settings.apiBase.replace(/\/$/, '');
  const url = `${base}${path}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const token = jwt ?? settings.jwt;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string; message?: string };
      message = body.detail ?? body.message ?? message;
    } catch {
      // ignore JSON parse failure
    }
    throw new ApiError(response.status, message);
  }

  // 204 No Content
  if (response.status === 204) return undefined as unknown as T;

  return response.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function login(
  email: string,
  password: string,
): Promise<AuthLoginResponse> {
  return apiFetch<AuthLoginResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    null, // no JWT for login
  );
}

export async function logout(): Promise<void> {
  // JWT is stateless; local token removal handles logout.
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

export async function postSync(payload: SyncRequest): Promise<SyncResponse> {
  const mappedSessions = payload.sessions.map((s) => ({
    domain: s.domain,
    url: s.url,
    duration_seconds: s.durationSeconds,
    started_at: s.startedAt,
    ended_at: s.endedAt,
    device_id: s.deviceId || payload.deviceId,
  }));

  return apiFetch<SyncResponse>('/api/sync', {
    method: 'POST',
    body: JSON.stringify({ sessions: mappedSessions }),
  });
}

// ---------------------------------------------------------------------------
// Re-export error type for callers
// ---------------------------------------------------------------------------

export { ApiError };
