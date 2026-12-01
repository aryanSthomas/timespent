// services/api.ts
// Typed API client for TimeSpent backend

import * as SecureStore from 'expo-secure-store';

// ─── Constants ────────────────────────────────────────────────────────────────

export const JWT_KEY = 'timespent_jwt';
export const API_URL_KEY = 'timespent_api_url';

function resolveDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE;
  if (envUrl) return envUrl.replace(/\/$/, '');
  return 'https://timespent-api.onrender.com';
}

export const DEFAULT_API_URL = resolveDefaultApiUrl();

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AuthTokens {
  access_token: string;
  token_type: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DomainStat {
  domain:    string;
  seconds:   number;
  category:  string;
  favicon?:  string;
}

export interface DailySummary {
  date:         string;
  total_seconds: number;
  domain_stats: DomainStat[];
  ai_summary:   string;
  generated_at: string | null;
}

export interface BrowsingSession {
  id:         string;
  domain:     string;
  url:        string;
  title:      string;
  started_at: string;
  ended_at:   string;
  seconds:    number;
  category:   string;
}

export interface SessionsResponse {
  date:     string;
  sessions: BrowsingSession[];
}

export interface CalendarDayStat {
  date:          string; // YYYY-MM-DD
  total_seconds: number;
  session_count: number;
}

export interface CalendarMonthResponse {
  month:               string; // YYYY-MM
  month_total_seconds: number;
  days:                CalendarDayStat[];
}

export interface ApiError {
  detail: string;
  status: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Retrieve the stored base URL, falling back to the default. */
async function getBaseUrl(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(API_URL_KEY);
    return stored?.trim() || DEFAULT_API_URL;
  } catch {
    return DEFAULT_API_URL;
  }
}

/** Retrieve the stored JWT, or null. */
export async function getToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(JWT_KEY);
  } catch {
    return null;
  }
}

/** Persist a JWT. */
export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(JWT_KEY, token);
}

/** Remove the stored JWT (logout). */
export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(JWT_KEY);
}

/** Persist a custom API base URL. */
export async function setApiUrl(url: string): Promise<void> {
  await SecureStore.setItemAsync(API_URL_KEY, url.trim());
}

/** Retrieve the custom API base URL (or the default). */
export async function getApiUrl(): Promise<string> {
  return getBaseUrl();
}

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

type OnUnauthorized = () => void;

let _onUnauthorized: OnUnauthorized | null = null;

/** Register a callback that fires when any request returns 401. */
export function registerUnauthorizedHandler(handler: OnUnauthorized): void {
  _onUnauthorized = handler;
}

interface RequestOptions {
  method?:  'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?:    unknown;
  headers?: Record<string, string>;
  /** Skip attaching JWT (e.g. for login). */
  public?:  boolean;
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const baseUrl = await getBaseUrl();
  const url = `${baseUrl}${path}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...options.headers,
  };

  if (!options.public) {
    const token = await getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const response = await fetch(url, {
    method:  options.method ?? 'GET',
    headers,
    body:    options.body != null ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401) {
    await clearToken();
    _onUnauthorized?.();
    const err: ApiError = { detail: 'Session expired. Please log in again.', status: 401 };
    throw err;
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const json = await response.json();
      detail = json?.detail ?? detail;
    } catch { /* ignore */ }
    const err: ApiError = { detail, status: response.status };
    throw err;
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function categorizeDomain(domain: string): string {
  const d = domain.toLowerCase();
  if (/github|gitlab|stackoverflow|vercel|linear|notion|figma|docs\.google|colab\.research|render\.com|supabase|chatgpt|claude/.test(d)) {
    return 'productivity';
  }
  if (/twitter|x\.com|reddit|facebook|instagram|linkedin|threads|discord/.test(d)) {
    return 'social';
  }
  if (/youtube|netflix|twitch|spotify|hulu|disney|hianime|1tube|crunchyroll|anime/.test(d)) {
    return 'entertainment';
  }
  if (/news|bbc|cnn|nytimes|hackernews|ycombinator|medium|substack/.test(d)) {
    return 'news';
  }
  return 'other';
}

interface BackendUser {
  id: string;
  email: string;
  timezone: string;
  created_at: string;
}

interface BackendAuthResponse {
  user: BackendUser;
  token: AuthTokens;
}

interface BackendDailySummary {
  id: number;
  date: string;
  ai_summary: string | null;
  top_domains: Array<{
    domain: string;
    total_seconds: number;
    percentage: number;
  }>;
  total_seconds: number;
  generated_at: string | null;
}

interface BackendSessionsResponse {
  sessions: Array<{
    id: number;
    domain: string;
    url: string | null;
    duration_seconds: number;
    started_at: string;
    ended_at: string | null;
    device_id: string | null;
    synced_at: string;
  }>;
  total: number;
}

function mapUser(u: BackendUser): User {
  return {
    id: u.id,
    email: u.email,
    name: u.email.split('@')[0],
    created_at: u.created_at,
  };
}

function mapSummary(raw: BackendDailySummary): DailySummary {
  return {
    date: raw.date,
    total_seconds: raw.total_seconds,
    domain_stats: (raw.top_domains ?? []).map(d => ({
      domain: d.domain,
      seconds: d.total_seconds,
      category: categorizeDomain(d.domain),
    })),
    ai_summary: raw.ai_summary ?? '',
    generated_at: raw.generated_at,
  };
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function login(email: string, password: string): Promise<LoginResponse> {
  const raw = await request<BackendAuthResponse>('/auth/login', {
    method: 'POST',
    public: true,
    body:   { email, password },
  });
  return {
    access_token: raw.token.access_token,
    token_type:   raw.token.token_type,
    user:         mapUser(raw.user),
  };
}

export async function fetchMe(): Promise<User> {
  const raw = await request<BackendUser>('/auth/me');
  return mapUser(raw);
}

// ─── Summary ──────────────────────────────────────────────────────────────────

/**
 * Fetch the daily summary for a given date (YYYY-MM-DD).
 */
export async function fetchSummary(date: string): Promise<DailySummary> {
  try {
    const raw = await request<BackendDailySummary>(
      `/api/summary/daily?date=${encodeURIComponent(date)}`,
    );
    return mapSummary(raw);
  } catch (err) {
    if ((err as ApiError)?.status === 404) {
      return {
        date,
        total_seconds: 0,
        domain_stats:  [],
        ai_summary:    '',
        generated_at:  null,
      };
    }
    throw err;
  }
}

/**
 * Trigger re-generation of the AI summary for a date.
 */
export async function regenerateSummary(date: string): Promise<DailySummary> {
  const raw = await request<BackendDailySummary>('/api/summary/generate', {
    method: 'POST',
    body:   { date, force: true },
  });
  return mapSummary(raw);
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

/**
 * Fetch all browsing sessions for a given date (YYYY-MM-DD).
 */
export async function fetchSessions(date: string): Promise<SessionsResponse> {
  const [y, m, d] = date.split('-').map(Number);
  const dateFrom = new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
  const dateTo = new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
  const raw = await request<BackendSessionsResponse>(
    `/api/sessions?date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}&limit=500`,
  );
  return {
    date,
    sessions: raw.sessions.map(s => ({
      id:         String(s.id),
      domain:     s.domain,
      url:        s.url ?? '',
      title:      s.domain,
      started_at: s.started_at,
      ended_at:   s.ended_at ?? s.started_at,
      seconds:    s.duration_seconds,
      category:   categorizeDomain(s.domain),
    })),
  };
}

/**
 * Fetch daily totals for every day in a month (YYYY-MM).
 */
export async function fetchCalendar(month: string): Promise<CalendarMonthResponse> {
  const tzOffsetMinutes = -new Date().getTimezoneOffset();
  return request<CalendarMonthResponse>(
    `/api/sessions/calendar?month=${encodeURIComponent(month)}&tz_offset_minutes=${tzOffsetMinutes}`,
  );
}

// ─── Notifications ────────────────────────────────────────────────────────────

export interface NotificationSettings {
  enabled:      boolean;
  daily_digest: boolean;
  digest_time:  string; // "HH:MM"
}

export async function fetchNotificationSettings(): Promise<NotificationSettings> {
  return request<NotificationSettings>('/settings/notifications');
}

export async function updateNotificationSettings(
  settings: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  return request<NotificationSettings>('/settings/notifications', {
    method: 'PATCH',
    body:   settings,
  });
}

export async function registerPushToken(expoPushToken: string): Promise<void> {
  return request<void>('/settings/push-token', {
    method: 'POST',
    body:   { token: expoPushToken },
  });
}
