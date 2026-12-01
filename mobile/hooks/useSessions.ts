// hooks/useSessions.ts
// Fetch and cache browsing sessions for a given date using React Query

import { useQuery } from '@tanstack/react-query';
import {
  fetchSessions,
  fetchCalendar,
  type BrowsingSession,
  type SessionsResponse,
  type CalendarMonthResponse,
  type ApiError,
} from '../services/api';
import { todayISO } from '../utils/format';

// ─── Query keys ───────────────────────────────────────────────────────────────

export const sessionKeys = {
  all:      ['sessions'] as const,
  byDate:   (date: string) => ['sessions', date] as const,
  calendar: (month: string) => ['calendar', month] as const,
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SessionsByDomain {
  domain:   string;
  category: string;
  seconds:  number;
  sessions: BrowsingSession[];
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

interface UseSessionsOptions {
  date?:    string;
  enabled?: boolean;
}

export function useSessions(options: UseSessionsOptions = {}) {
  const { date = todayISO(), enabled = true } = options;

  const query = useQuery<SessionsResponse, ApiError>({
    queryKey: sessionKeys.byDate(date),
    queryFn:  () => fetchSessions(date),
    enabled,
    staleTime:   30 * 1000,      // 30 seconds
    gcTime:      30 * 60 * 1000,
    retry: (failCount, error) => {
      if (error.status === 401 || error.status === 404) return false;
      return failCount < 2;
    },
  });

  /** Sessions flat list */
  const sessions = query.data?.sessions ?? [];

  /** Sessions grouped by domain, sorted by time descending */
  const byDomain: SessionsByDomain[] = groupByDomain(sessions);

  /** Total seconds across all sessions */
  const totalSeconds = sessions.reduce((sum, s) => sum + s.seconds, 0);

  return {
    sessions,
    byDomain,
    totalSeconds,
    isLoading:  query.isLoading,
    isFetching: query.isFetching,
    isError:    query.isError,
    error:      query.error,
    refetch:    query.refetch,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function groupByDomain(sessions: BrowsingSession[]): SessionsByDomain[] {
  const map = new Map<string, SessionsByDomain>();

  for (const session of sessions) {
    const existing = map.get(session.domain);
    if (existing) {
      existing.seconds += session.seconds;
      existing.sessions.push(session);
    } else {
      map.set(session.domain, {
        domain:   session.domain,
        category: session.category,
        seconds:  session.seconds,
        sessions: [session],
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.seconds - a.seconds);
}

// ─── Calendar hook ────────────────────────────────────────────────────────────

export function useCalendar(month: string) {
  const query = useQuery<CalendarMonthResponse, ApiError>({
    queryKey: sessionKeys.calendar(month),
    queryFn:  () => fetchCalendar(month),
    staleTime: 30 * 1000,
    gcTime:    30 * 60 * 1000,
    retry: (failCount, error) => {
      if (error.status === 401 || error.status === 404) return false;
      return failCount < 2;
    },
  });

  const dayMap = new Map<string, number>();
  for (const d of query.data?.days ?? []) {
    dayMap.set(d.date, d.total_seconds);
  }

  return {
    dayMap,
    monthTotalSeconds: query.data?.month_total_seconds ?? 0,
    isLoading:         query.isLoading,
    isFetching:        query.isFetching,
    refetch:           query.refetch,
  };
}
