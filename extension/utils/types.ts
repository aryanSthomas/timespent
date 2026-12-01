/// <reference types="vite/client" />
// utils/types.ts
// Shared TypeScript types for the TimeSpent extension.

/** A single recorded browsing session on one domain/URL. */
export interface SessionEntry {
  /** UUID v4 — unique per session */
  id: string;
  /** Hostname extracted from the URL, e.g. "github.com" */
  domain: string;
  /** Full URL recorded at session start */
  url: string;
  /** Duration of the session in whole seconds */
  durationSeconds: number;
  /** ISO-8601 timestamp when the session started */
  startedAt: string;
  /** ISO-8601 timestamp when the session ended */
  endedAt: string;
  /** Stable per-device identifier (UUID stored in storage.local) */
  deviceId: string;
  /** Whether this session has been successfully pushed to the API */
  synced: boolean;
}

/** Represents a tab currently being tracked (not yet ended). */
export interface ActiveSession {
  tabId: number;
  url: string;
  domain: string;
  startedAt: string; // ISO
}

/** Shape of the value stored under the "settings" key in storage.local */
export interface ExtensionSettings {
  apiBase: string;
  syncIntervalSeconds: number;
  excludedDomains: string[];
  jwt: string | null;
  deviceId: string;
}

/** Response from POST /auth/login */
export interface AuthLoginResponse {
  user: {
    id: string;
    email: string;
    timezone: string;
    created_at: string;
  };
  token: {
    access_token: string;
    token_type: string;
    expires_in: number;
  };
}

/** Request body for POST /api/sync */
export interface SyncRequest {
  sessions: SessionEntry[];
  deviceId: string;
}

/** Response body from POST /api/sync */
export interface SyncResponse {
  inserted: number;
  updated: number;
  total: number;
}

/** Keys used in browser.storage.local */
export const STORAGE_KEYS = {
  SESSIONS: 'sessions',
  SETTINGS: 'settings',
  ACTIVE_SESSION: 'activeSession',
  SYNC_RETRY_COUNT: 'syncRetryCount',
  SYNC_NEXT_ATTEMPT: 'syncNextAttempt',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/** Default extension settings */
export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiBase: import.meta.env.VITE_API_BASE ?? 'http://localhost:8000',
  syncIntervalSeconds: 60,
  excludedDomains: [],
  jwt: null,
  deviceId: '',
};
