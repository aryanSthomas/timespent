// utils/storage.ts
// Typed wrappers around browser.storage.local.
// All reads/writes are strongly typed via generics.

import browser from 'webextension-polyfill';
import {
  SessionEntry,
  ExtensionSettings,
  ActiveSession,
  STORAGE_KEYS,
  DEFAULT_SETTINGS,
} from './types';
import { v4 as uuidv4 } from 'uuid';

// ---------------------------------------------------------------------------
// Low-level helpers
// ---------------------------------------------------------------------------

async function get<T>(key: string, fallback: T): Promise<T> {
  const result = await browser.storage.local.get(key);
  return key in result ? (result[key] as T) : fallback;
}

async function set<T>(key: string, value: T): Promise<void> {
  await browser.storage.local.set({ [key]: value });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getSettings(): Promise<ExtensionSettings> {
  const stored = await get<Partial<ExtensionSettings>>(
    STORAGE_KEYS.SETTINGS,
    {},
  );
  const merged: ExtensionSettings = { ...DEFAULT_SETTINGS, ...stored };

  // Migrate stale localhost apiBase if built with a public default URL.
  if (
    stored.apiBase &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(stored.apiBase) &&
    !/localhost|127\.0\.0\.1/i.test(DEFAULT_SETTINGS.apiBase)
  ) {
    merged.apiBase = DEFAULT_SETTINGS.apiBase;
    await set(STORAGE_KEYS.SETTINGS, merged);
    await setSyncRetryCount(0);
    await setSyncNextAttempt(0);
  }

  // Ensure a stable deviceId exists.
  if (!merged.deviceId) {
    merged.deviceId = uuidv4();
    await setSettings(merged);
  }

  return merged;
}

export async function setSettings(
  settings: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await get<Partial<ExtensionSettings>>(
    STORAGE_KEYS.SETTINGS,
    {},
  );
  const updated: ExtensionSettings = {
    ...DEFAULT_SETTINGS,
    ...current,
    ...settings,
  };
  await set(STORAGE_KEYS.SETTINGS, updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function getSessions(): Promise<SessionEntry[]> {
  return get<SessionEntry[]>(STORAGE_KEYS.SESSIONS, []);
}

export async function appendSession(entry: SessionEntry): Promise<void> {
  const sessions = await getSessions();
  sessions.push(entry);
  await set(STORAGE_KEYS.SESSIONS, sessions);
}

export async function markSessionsSynced(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const sessions = await getSessions();
  const updated = sessions.map((s) =>
    idSet.has(s.id) ? { ...s, synced: true } : s,
  );
  await set(STORAGE_KEYS.SESSIONS, updated);
}

/** Remove sessions that are synced and older than `maxAgeMs` (default: 7 days). */
export async function pruneOldSessions(
  maxAgeMs = 7 * 24 * 60 * 60 * 1000,
): Promise<void> {
  const sessions = await getSessions();
  const cutoff = Date.now() - maxAgeMs;
  const kept = sessions.filter(
    (s) => !s.synced || new Date(s.endedAt).getTime() > cutoff,
  );
  await set(STORAGE_KEYS.SESSIONS, kept);
}

export async function getUnsyncedSessions(): Promise<SessionEntry[]> {
  const sessions = await getSessions();
  return sessions.filter((s) => !s.synced);
}

// ---------------------------------------------------------------------------
// Active session (the tab currently being tracked)
// ---------------------------------------------------------------------------

export async function getActiveSession(): Promise<ActiveSession | null> {
  return get<ActiveSession | null>(STORAGE_KEYS.ACTIVE_SESSION, null);
}

export async function setActiveSession(
  session: ActiveSession | null,
): Promise<void> {
  await set(STORAGE_KEYS.ACTIVE_SESSION, session);
}

// ---------------------------------------------------------------------------
// Sync back-off metadata
// ---------------------------------------------------------------------------

export async function getSyncRetryCount(): Promise<number> {
  return get<number>(STORAGE_KEYS.SYNC_RETRY_COUNT, 0);
}

export async function setSyncRetryCount(count: number): Promise<void> {
  await set(STORAGE_KEYS.SYNC_RETRY_COUNT, count);
}

export async function getSyncNextAttempt(): Promise<number> {
  return get<number>(STORAGE_KEYS.SYNC_NEXT_ATTEMPT, 0);
}

export async function setSyncNextAttempt(ts: number): Promise<void> {
  await set(STORAGE_KEYS.SYNC_NEXT_ATTEMPT, ts);
}

// ---------------------------------------------------------------------------
// Today's aggregated stats (derived — not stored separately)
// ---------------------------------------------------------------------------

export interface DomainStat {
  domain: string;
  totalSeconds: number;
}

export async function getTodayStats(): Promise<{
  totalSeconds: number;
  topDomains: DomainStat[];
}> {
  const sessions = await getSessions();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const startTs = todayStart.getTime();

  const todaySessions = sessions.filter(
    (s) => new Date(s.startedAt).getTime() >= startTs,
  );

  let totalSeconds = 0;
  const domainMap = new Map<string, number>();

  for (const s of todaySessions) {
    totalSeconds += s.durationSeconds;
    domainMap.set(s.domain, (domainMap.get(s.domain) ?? 0) + s.durationSeconds);
  }

  const topDomains: DomainStat[] = [...domainMap.entries()]
    .map(([domain, totalSeconds]) => ({ domain, totalSeconds }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds)
    .slice(0, 5);

  return { totalSeconds, topDomains };
}
