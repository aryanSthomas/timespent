// entrypoints/popup/App.tsx
// Popup UI — Today's time stats, top domains, live ticker, sync status.

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import browser from 'webextension-polyfill';
import { getTodayStats, DomainStat, getSettings } from '../../utils/storage';
import { getSyncStatus, SyncStatus } from '../../utils/sync';
import type { ActiveSession } from '../../utils/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatSeconds(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [
    String(h).padStart(2, '0'),
    String(m).padStart(2, '0'),
    String(s).padStart(2, '0'),
  ].join(':');
}

function formatSecondsShort(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface DomainBarProps {
  stat: DomainStat;
  maxSeconds: number;
  rank: number;
}

const RANK_COLORS = [
  '#00BFA5', // 1st — teal
  '#3B82F6', // 2nd — blue
  '#8B5CF6', // 3rd — violet
  '#F59E0B', // 4th — amber
  '#EF4444', // 5th — red
];

function DomainBar({ stat, maxSeconds, rank }: DomainBarProps) {
  const pct = maxSeconds > 0 ? (stat.totalSeconds / maxSeconds) * 100 : 0;
  const color = RANK_COLORS[rank] ?? RANK_COLORS[RANK_COLORS.length - 1];

  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: 4,
          fontSize: 13,
        }}
      >
        <span
          style={{
            color: '#cbd5e1',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '200px',
          }}
          title={stat.domain}
        >
          {stat.domain}
        </span>
        <span style={{ color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
          {formatSecondsShort(stat.totalSeconds)}
        </span>
      </div>
      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: '#1e293b',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            borderRadius: 3,
            background: color,
            transition: 'width 0.4s ease',
          }}
        />
      </div>
    </div>
  );
}

function SyncBadge({ status }: { status: SyncStatus | null }) {
  if (!status) return null;

  if (!status.hasAuth) {
    return (
      <span
        style={{
          fontSize: 11,
          color: '#94a3b8',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <span style={{ color: '#f59e0b' }}>⚠</span> Not logged in
      </span>
    );
  }

  if (status.pendingCount > 0 && status.retryCount > 0) {
    return (
      <span
        style={{
          fontSize: 11,
          color: '#f87171',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <span>↻</span> {status.pendingCount} pending (retry {status.retryCount})
      </span>
    );
  }

  if (status.pendingCount > 0) {
    return (
      <span
        style={{
          fontSize: 11,
          color: '#60a5fa',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <span>↑</span> {status.pendingCount} queued
      </span>
    );
  }

  return (
    <span
      style={{
        fontSize: 11,
        color: '#34d399',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <span>✓</span> Synced
    </span>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function App() {
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [topDomains, setTopDomains] = useState<DomainStat[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(
    null,
  );
  const [liveTick, setLiveTick] = useState(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);

  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch stats from storage.
  const refreshStats = useCallback(async () => {
    const [stats, syncSt] = await Promise.all([
      getTodayStats(),
      getSyncStatus(),
    ]);
    setTotalSeconds(stats.totalSeconds);
    setTopDomains(stats.topDomains);
    setSyncStatus(syncSt);
    setLoading(false);
  }, []);

  // Fetch current active session from background.
  const refreshActive = useCallback(async () => {
    try {
      const response = (await browser.runtime.sendMessage({
        type: 'GET_ACTIVE_SESSION',
      })) as { active: ActiveSession | null };
      setActiveSession(response.active);
    } catch {
      setActiveSession(null);
    }
  }, []);

  useEffect(() => {
    // Initial load
    void refreshStats();
    void refreshActive();

    // Refresh stats every 5 seconds.
    const statsInterval = setInterval(() => {
      void refreshStats();
      void refreshActive();
    }, 5_000);

    // Live ticker every second.
    tickRef.current = setInterval(() => {
      setLiveTick((t) => t + 1);
    }, 1_000);

    return () => {
      clearInterval(statsInterval);
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [refreshStats, refreshActive]);

  const openOptions = () => {
    void browser.runtime.openOptionsPage();
  };

  const forceSync = async () => {
    setSyncing(true);
    try {
      await browser.runtime.sendMessage({ type: 'FORCE_SYNC' });
      await refreshStats();
    } finally {
      setSyncing(false);
    }
  };

  // Live session duration in seconds (ticks every second).
  const liveSessionSeconds = activeSession
    ? Math.floor(
        (Date.now() - new Date(activeSession.startedAt).getTime()) / 1000,
      ) + liveTick * 0 // liveTick forces re-render; actual computation is live
    : 0;

  // Re-compute live each render (liveTick drives re-render).
  const currentLiveSeconds = activeSession
    ? Math.floor(
        (Date.now() - new Date(activeSession.startedAt).getTime()) / 1000,
      )
    : 0;

  void liveSessionSeconds; // used indirectly via currentLiveSeconds

  const maxDomainSeconds = topDomains[0]?.totalSeconds ?? 1;

  // ---- Render ----
  return (
    <div
      style={{
        width: 360,
        minHeight: 480,
        background: 'linear-gradient(160deg, #0f172a 0%, #1e293b 100%)',
        color: '#f8fafc',
        fontFamily: "'Inter', system-ui, sans-serif",
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '16px 20px 12px',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 20 }}>⏱</span>
          <span style={{ fontWeight: 700, fontSize: 15, color: '#00BFA5' }}>
            TimeSpent
          </span>
        </div>
        <button
          onClick={openOptions}
          style={{
            background: 'none',
            border: '1px solid #334155',
            borderRadius: 6,
            color: '#94a3b8',
            fontSize: 12,
            padding: '4px 10px',
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseOver={(e) => {
            (e.currentTarget as HTMLButtonElement).style.borderColor = '#00BFA5';
            (e.currentTarget as HTMLButtonElement).style.color = '#00BFA5';
          }}
          onMouseOut={(e) => {
            (e.currentTarget as HTMLButtonElement).style.borderColor = '#334155';
            (e.currentTarget as HTMLButtonElement).style.color = '#94a3b8';
          }}
        >
          ⚙ Settings
        </button>
      </div>

      {/* Total time today */}
      <div
        style={{
          padding: '20px 20px 12px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Today's total
        </div>
        {loading ? (
          <div style={{ fontSize: 36, fontWeight: 700, color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
            --:--:--
          </div>
        ) : (
          <div
            style={{
              fontSize: 36,
              fontWeight: 700,
              color: '#00BFA5',
              letterSpacing: '-0.02em',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatSeconds(totalSeconds + (activeSession ? currentLiveSeconds : 0))}
          </div>
        )}
      </div>

      {/* Active site */}
      {activeSession && (
        <div
          style={{
            margin: '0 20px 16px',
            padding: '10px 14px',
            background: '#0f2027',
            border: '1px solid #00BFA530',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: '#00BFA5',
              flexShrink: 0,
              boxShadow: '0 0 6px #00BFA5',
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          />
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#e2e8f0',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={activeSession.domain}
            >
              {activeSession.domain}
            </div>
            <div style={{ fontSize: 11, color: '#64748b' }}>active now</div>
          </div>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: '#00BFA5',
              fontVariantNumeric: 'tabular-nums',
              flexShrink: 0,
            }}
          >
            {formatSecondsShort(currentLiveSeconds)}
          </div>
        </div>
      )}

      {/* Top 5 domains */}
      <div style={{ padding: '0 20px', flex: 1 }}>
        <div
          style={{
            fontSize: 11,
            color: '#475569',
            marginBottom: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontWeight: 600,
          }}
        >
          Top sites today
        </div>
        {loading ? (
          <div style={{ color: '#334155', fontSize: 13, textAlign: 'center', paddingTop: 20 }}>
            Loading…
          </div>
        ) : topDomains.length === 0 ? (
          <div
            style={{
              color: '#475569',
              fontSize: 13,
              textAlign: 'center',
              paddingTop: 20,
            }}
          >
            No activity recorded yet today.
          </div>
        ) : (
          topDomains.map((stat, i) => (
            <DomainBar
              key={stat.domain}
              stat={stat}
              maxSeconds={maxDomainSeconds}
              rank={i}
            />
          ))
        )}
      </div>

      {/* Footer — sync status */}
      <div
        style={{
          padding: '12px 20px',
          borderTop: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <SyncBadge status={syncStatus} />
        <button
          onClick={() => void forceSync()}
          disabled={syncing}
          style={{
            background: syncing ? '#1e293b' : '#00BFA515',
            border: '1px solid #00BFA530',
            borderRadius: 6,
            color: syncing ? '#475569' : '#00BFA5',
            fontSize: 11,
            padding: '4px 10px',
            cursor: syncing ? 'default' : 'pointer',
            transition: 'all 0.15s',
            fontWeight: 500,
          }}
        >
          {syncing ? 'Syncing…' : '↑ Sync now'}
        </button>
      </div>

      {/* Pulse keyframe (injected via style tag) */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
