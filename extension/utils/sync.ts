// utils/sync.ts
// Offline-first sync engine with exponential back-off.
//
// Flow:
//   1. Load all un-synced sessions from storage.
//   2. POST them to ${API_BASE}/api/sync with the stored JWT.
//   3. On success → mark sessions as synced; reset retry counter.
//   4. On failure → schedule next attempt with exponential back-off
//      (capped at 5 minutes, max 5 retries before giving up for this cycle).

import {
  getUnsyncedSessions,
  markSessionsSynced,
  getSettings,
  getSyncRetryCount,
  setSyncRetryCount,
  getSyncNextAttempt,
  setSyncNextAttempt,
  pruneOldSessions,
} from './storage';
import { postSync, ApiError } from './api';

// ---------------------------------------------------------------------------
// Back-off constants
// ---------------------------------------------------------------------------

const MAX_RETRIES = 5;
/** Initial back-off delay in milliseconds (10 seconds). */
const INITIAL_BACKOFF_MS = 10_000;
/** Back-off multiplier applied on each retry. */
const BACKOFF_MULTIPLIER = 2;
/** Maximum back-off cap (5 minutes). */
const MAX_BACKOFF_MS = 5 * 60 * 1000;

function computeNextBackoff(retryCount: number): number {
  const delay = INITIAL_BACKOFF_MS * Math.pow(BACKOFF_MULTIPLIER, retryCount);
  return Math.min(delay, MAX_BACKOFF_MS);
}

// ---------------------------------------------------------------------------
// Main sync function
// ---------------------------------------------------------------------------

/**
 * Attempt to sync all un-synced sessions.
 * This is called by the background alarm ticker every N seconds.
 *
 * Returns:
 *   "synced"   — data was sent successfully
 *   "skipped"  — nothing to sync, or not yet time for a retry
 *   "failed"   — sync attempt was made but failed
 *   "no-auth"  — no JWT stored; cannot sync
 */
export type SyncResult = 'synced' | 'skipped' | 'failed' | 'no-auth';

export async function runSync(): Promise<SyncResult> {
  const settings = await getSettings();

  if (!settings.jwt) {
    console.debug('[TimeSpent:sync] no JWT — skipping');
    return 'no-auth';
  }

  // Check back-off window.
  const retryCount = await getSyncRetryCount();
  const nextAttempt = await getSyncNextAttempt();

  if (retryCount > 0 && Date.now() < nextAttempt) {
    const waitSec = Math.round((nextAttempt - Date.now()) / 1000);
    console.debug(`[TimeSpent:sync] back-off active — ${waitSec}s remaining`);
    return 'skipped';
  }

  if (retryCount >= MAX_RETRIES) {
    // Reset after exhausting retries so we try again next full cycle.
    console.warn(
      '[TimeSpent:sync] max retries reached — resetting counter for next cycle',
    );
    await setSyncRetryCount(0);
    await setSyncNextAttempt(0);
    return 'failed';
  }

  const unsynced = await getUnsyncedSessions();
  if (unsynced.length === 0) {
    console.debug('[TimeSpent:sync] nothing to sync');
    return 'skipped';
  }

  console.debug(`[TimeSpent:sync] syncing ${unsynced.length} session(s)…`);

  try {
    const response = await postSync({
      sessions: unsynced,
      deviceId: settings.deviceId,
    });

    const syncedIds = unsynced.map((s) => s.id);
    await markSessionsSynced(syncedIds);

    // Reset back-off on success.
    await setSyncRetryCount(0);
    await setSyncNextAttempt(0);

    // House-keeping: prune old synced records.
    await pruneOldSessions();

    console.debug(
      `[TimeSpent:sync] success — ${response.inserted} inserted, ${response.updated} updated (${response.total} total)`,
    );
    return 'synced';
  } catch (err) {
    const isNetworkError = !(err instanceof ApiError);
    const is401 = err instanceof ApiError && err.status === 401;

    if (is401) {
      // JWT expired or revoked — clear it so the popup shows the login prompt.
      console.warn('[TimeSpent:sync] 401 Unauthorized — clearing JWT');
      const { setSettings } = await import('./storage');
      await setSettings({ jwt: null });
      await setSyncRetryCount(0);
      await setSyncNextAttempt(0);
      return 'no-auth';
    }

    const newRetryCount = retryCount + 1;
    const backoffMs = computeNextBackoff(retryCount);
    const nextAttemptTs = Date.now() + backoffMs;

    await setSyncRetryCount(newRetryCount);
    await setSyncNextAttempt(nextAttemptTs);

    console.warn(
      `[TimeSpent:sync] attempt ${newRetryCount}/${MAX_RETRIES} failed` +
        (isNetworkError ? ' (network)' : ` (HTTP ${(err as ApiError).status})`) +
        ` — next retry in ${backoffMs / 1000}s`,
      err,
    );

    return 'failed';
  }
}

// ---------------------------------------------------------------------------
// Sync status (for the popup UI)
// ---------------------------------------------------------------------------

export interface SyncStatus {
  retryCount: number;
  nextAttemptAt: number; // epoch ms; 0 = no pending retry
  hasAuth: boolean;
  pendingCount: number;
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const [retryCount, nextAttemptAt, settings, unsynced] = await Promise.all([
    getSyncRetryCount(),
    getSyncNextAttempt(),
    getSettings(),
    getUnsyncedSessions(),
  ]);
  return {
    retryCount,
    nextAttemptAt,
    hasAuth: Boolean(settings.jwt),
    pendingCount: unsynced.length,
  };
}
