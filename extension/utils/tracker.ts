// utils/tracker.ts
// Core tab-tracking state machine.
// Manages the lifecycle: tab activated → timer starts → tab deactivated → session saved.

import browser from 'webextension-polyfill';
import { v4 as uuidv4 } from 'uuid';
import { SessionEntry, ActiveSession } from './types';
import {
  getActiveSession,
  setActiveSession,
  appendSession,
  getSettings,
} from './storage';

// ---------------------------------------------------------------------------
// URL helpers
// ---------------------------------------------------------------------------

/** Protocols/prefixes that should never be tracked. */
const SKIP_PROTOCOLS = [
  'chrome://',
  'chrome-extension://',
  'moz-extension://',
  'about:',
  'edge://',
  'opera://',
  'brave://',
  'file://',
  'data:',
  'javascript:',
  'blob:',
];

export function shouldTrackUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return !SKIP_PROTOCOLS.some((prefix) => url.startsWith(prefix));
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// ---------------------------------------------------------------------------
// Session lifecycle
// ---------------------------------------------------------------------------

/**
 * Called whenever a new URL/tab becomes active.
 * Ends the current active session (if any) and starts a new one.
 */
export async function handleTabActivated(
  url: string,
  tabId: number,
): Promise<void> {
  const existing = await getActiveSession();
  // Avoid splitting/discarding <2s chunks if the same tab & URL is already active.
  if (existing && existing.tabId === tabId && existing.url === url) {
    return;
  }

  // First, end whatever was running before.
  await endActiveSession();

  const settings = await getSettings();
  const domain = extractDomain(url);

  // Skip excluded domains.
  if (settings.excludedDomains.includes(domain)) return;
  // Skip internal pages.
  if (!shouldTrackUrl(url)) return;

  const newSession: ActiveSession = {
    tabId,
    url,
    domain,
    startedAt: new Date().toISOString(),
  };

  await setActiveSession(newSession);
}

/**
 * Ends the currently active session, persists it to storage, and clears state.
 * Returns the saved SessionEntry or null if there was nothing active.
 */
export async function endActiveSession(): Promise<SessionEntry | null> {
  const active = await getActiveSession();
  if (!active) return null;

  const endedAt = new Date();
  const startedAt = new Date(active.startedAt);
  const durationSeconds = Math.round(
    (endedAt.getTime() - startedAt.getTime()) / 1000,
  );

  // Discard sessions shorter than 2 seconds (noise from rapid tab switching).
  if (durationSeconds < 2) {
    await setActiveSession(null);
    return null;
  }

  const settings = await getSettings();

  const entry: SessionEntry = {
    id: uuidv4(),
    domain: active.domain,
    url: active.url,
    durationSeconds,
    startedAt: active.startedAt,
    endedAt: endedAt.toISOString(),
    deviceId: settings.deviceId,
    synced: false,
  };

  await appendSession(entry);
  await setActiveSession(null);

  console.debug('[TimeSpent] session saved', entry);
  return entry;
}

/**
 * Flush elapsed time for a long-running active session without stopping it.
 * Used right before periodic sync so long sessions (e.g. watching video)
 * appear on the backend & mobile app in near real-time and survive browser restarts.
 */
export async function checkpointActiveSession(): Promise<SessionEntry | null> {
  const active = await getActiveSession();
  if (!active) return null;

  const now = new Date();
  const startedAt = new Date(active.startedAt);
  const durationSeconds = Math.round(
    (now.getTime() - startedAt.getTime()) / 1000,
  );

  // Only checkpoint once at least 15 seconds have elapsed.
  if (durationSeconds < 15) return null;

  const settings = await getSettings();
  const entry: SessionEntry = {
    id: uuidv4(),
    domain: active.domain,
    url: active.url,
    durationSeconds,
    startedAt: active.startedAt,
    endedAt: now.toISOString(),
    deviceId: settings.deviceId,
    synced: false,
  };

  await appendSession(entry);
  await setActiveSession({
    ...active,
    startedAt: now.toISOString(),
  });

  console.debug('[TimeSpent] session checkpointed', entry);
  return entry;
}

// ---------------------------------------------------------------------------
// Idle detection
// ---------------------------------------------------------------------------

/** Threshold (in seconds) of system idle before we pause tracking. */
const IDLE_THRESHOLD_SECONDS = 180;

/**
 * Query whether the system is currently idle/locked.
 * Pauses active tracking if locked, or if idle AND the active tab is not playing audio/video.
 */
export async function checkIdleAndPause(): Promise<void> {
  try {
    const state = await browser.idle.queryState(IDLE_THRESHOLD_SECONDS);
    if (state === 'locked') {
      console.debug('[TimeSpent] system locked — ending active session');
      await endActiveSession();
      return;
    }

    if (state === 'idle') {
      const active = await getActiveSession();
      if (active) {
        try {
          const tab = await browser.tabs.get(active.tabId);
          if (tab.audible) {
            console.debug('[TimeSpent] tab is audible — keeping active session while watching/listening');
            return;
          }
        } catch {
          // Tab no longer exists.
        }
      }
      console.debug('[TimeSpent] system idle — ending active session');
      await endActiveSession();
    }
  } catch (err) {
    // idle API may not be available in all contexts; fail silently.
    console.warn('[TimeSpent] idle.queryState failed', err);
  }
}

// ---------------------------------------------------------------------------
// Tab URL resolution helper
// ---------------------------------------------------------------------------

/** Safely get the URL of a specific tab. Returns null if inaccessible. */
export async function getTabUrl(tabId: number): Promise<string | null> {
  try {
    const tab = await browser.tabs.get(tabId);
    return tab.url ?? null;
  } catch {
    return null;
  }
}
