// entrypoints/background.ts
// MV3 service worker — the heart of TimeSpent.
//
// Responsibilities:
//   • Track active tab URL + time via tabs events
//   • Persist completed sessions to storage.local
//   • Run a periodic sync alarm every N seconds
//   • Detect system idle and pause tracking

import { defineBackground } from 'wxt/sandbox';
import browser from 'webextension-polyfill';
import {
  handleTabActivated,
  endActiveSession,
  checkpointActiveSession,
  checkIdleAndPause,
  getTabUrl,
  shouldTrackUrl,
} from '../utils/tracker';
import { runSync } from '../utils/sync';
import { getSettings } from '../utils/storage';

// ---------------------------------------------------------------------------
// Alarm names
// ---------------------------------------------------------------------------

const ALARM_SYNC = 'timespent-sync';
const ALARM_IDLE_CHECK = 'timespent-idle-check';

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

export default defineBackground(() => {
  console.info('[TimeSpent] background service worker starting…');

  // ---- On install / update: set up alarms --------------------------------
  browser.runtime.onInstalled.addListener(async () => {
    await setupAlarms();
  });

  // Re-register alarms on service-worker restart (MV3 alarms persist but
  // onInstalled does not fire on restart — check at startup instead).
  setupAlarms();

  // ---- Tab tracking -------------------------------------------------------

  // A new tab (or window focus change) has become active.
  browser.tabs.onActivated.addListener(async (activeInfo) => {
    try {
      const win = await browser.windows.get(activeInfo.windowId);
      if (!win.focused) return;
    } catch {
      return;
    }
    const url = await getTabUrl(activeInfo.tabId);
    if (!url || !shouldTrackUrl(url)) {
      await endActiveSession();
      return;
    }
    await handleTabActivated(url, activeInfo.tabId);
  });

  // The active tab's URL changed (navigation within the same tab).
  browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    // Only react to fully loaded status changes with a URL update.
    if (changeInfo.status !== 'complete' && !changeInfo.url) return;

    // Only react if this tab is active in the currently focused window.
    try {
      const win = await browser.windows.getLastFocused();
      if (!win.focused || win.id === undefined || tab.windowId !== win.id) return;
      const activeTab = await browser.tabs
        .query({ active: true, windowId: win.id })
        .then((tabs) => tabs[0]);

      if (activeTab?.id === tabId) {
        const url = tab.url ?? changeInfo.url;
        if (!url || !shouldTrackUrl(url)) {
          await endActiveSession();
          return;
        }
        await handleTabActivated(url, tabId);
      }
    } catch {
      // Window may have closed.
    }
  });

  // A tab was closed — end its session if it was active.
  browser.tabs.onRemoved.addListener(async (tabId) => {
    const { getActiveSession } = await import('../utils/storage');
    const active = await getActiveSession();
    if (active?.tabId === tabId) {
      await endActiveSession();
    }
  });

  // Window focus changed — when focus moves to a non-browser window (windowId === -1)
  // we stop the timer (user switched to another app).
  browser.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === browser.windows.WINDOW_ID_NONE) {
      // User switched away from the browser entirely.
      await endActiveSession();
      return;
    }

    // User switched to another browser window — find the active tab there.
    try {
      const tabs = await browser.tabs.query({ active: true, windowId });
      const tab = tabs[0];
      if (tab?.id !== undefined && tab.url) {
        await handleTabActivated(tab.url, tab.id);
      }
    } catch {
      // Window may have already closed.
    }
  });

  // ---- Idle resume --------------------------------------------------------
  // If tracking was paused due to idle, resume when user becomes active again.
  try {
    browser.idle.setDetectionInterval(180);
    browser.idle.onStateChanged.addListener(async (newState) => {
      if (newState === 'active') {
        try {
          const win = await browser.windows.getLastFocused();
          if (!win.focused || win.id === undefined) return;
          const tabs = await browser.tabs.query({ active: true, windowId: win.id });
          const tab = tabs[0];
          if (tab?.id !== undefined && tab.url && shouldTrackUrl(tab.url)) {
            await handleTabActivated(tab.url, tab.id);
          }
        } catch {
          // Ignore focus/tab lookup errors.
        }
      } else if (newState === 'locked') {
        await endActiveSession();
      }
    });
  } catch {
    // idle.onStateChanged not supported in all environments.
  }

  // ---- Alarms (MV3-compatible periodic tasks) -----------------------------

  browser.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === ALARM_SYNC) {
      await checkpointActiveSession();
      const result = await runSync();
      console.debug('[TimeSpent] sync alarm fired, result:', result);
    } else if (alarm.name === ALARM_IDLE_CHECK) {
      await checkIdleAndPause();
    }
  });

  // ---- Message bus (from popup / options pages) ---------------------------

  browser.runtime.onMessage.addListener(
    (message: unknown, _sender, sendResponse) => {
      handleMessage(message)
        .then(sendResponse)
        .catch((err) => sendResponse({ error: String(err) }));
      return true; // keep message channel open for async response
    },
  );

  console.info('[TimeSpent] background listeners registered');
});

// ---------------------------------------------------------------------------
// Alarm setup
// ---------------------------------------------------------------------------

async function setupAlarms(): Promise<void> {
  const settings = await getSettings();
  const syncIntervalMinutes = Math.max(
    0.5, // minimum 30 seconds
    settings.syncIntervalSeconds / 60,
  );

  // Create or replace the sync alarm.
  await browser.alarms.create(ALARM_SYNC, {
    delayInMinutes: syncIntervalMinutes,
    periodInMinutes: syncIntervalMinutes,
  });

  // Idle check every 1 minute.
  await browser.alarms.create(ALARM_IDLE_CHECK, {
    delayInMinutes: 1,
    periodInMinutes: 1,
  });

  console.debug(
    `[TimeSpent] alarms set — sync every ${syncIntervalMinutes} min`,
  );
}

// ---------------------------------------------------------------------------
// Message handlers
// ---------------------------------------------------------------------------

type BackgroundMessage =
  | { type: 'FORCE_SYNC' }
  | { type: 'END_SESSION' }
  | { type: 'RELOAD_ALARMS' }
  | { type: 'GET_ACTIVE_SESSION' };

async function handleMessage(message: unknown): Promise<unknown> {
  const msg = message as BackgroundMessage;

  switch (msg.type) {
    case 'FORCE_SYNC': {
      await checkpointActiveSession();
      const result = await runSync();
      return { result };
    }

    case 'END_SESSION': {
      const session = await endActiveSession();
      return { session };
    }

    case 'RELOAD_ALARMS': {
      await browser.alarms.clearAll();
      await setupAlarms();
      return { ok: true };
    }

    case 'GET_ACTIVE_SESSION': {
      const { getActiveSession } = await import('../utils/storage');
      const active = await getActiveSession();
      return { active };
    }

    default:
      return { error: 'Unknown message type' };
  }
}
