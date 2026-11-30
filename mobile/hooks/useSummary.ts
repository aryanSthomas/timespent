// hooks/useSummary.ts
// Fetch and cache a daily summary using React Query

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchSummary,
  regenerateSummary,
  type DailySummary,
  type ApiError,
} from '../services/api';
import { todayISO } from '../utils/format';

// ─── Query keys ───────────────────────────────────────────────────────────────

export const summaryKeys = {
  all:    ['summaries'] as const,
  byDate: (date: string) => ['summaries', date] as const,
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

interface UseSummaryOptions {
  date?: string;
  enabled?: boolean;
}

export function useSummary(options: UseSummaryOptions = {}) {
  const { date = todayISO(), enabled = true } = options;

  const query = useQuery<DailySummary, ApiError>({
    queryKey: summaryKeys.byDate(date),
    queryFn:  () => fetchSummary(date),
    enabled,
    staleTime:   30 * 1000,      // 30 seconds
    gcTime:      30 * 60 * 1000, // 30 minutes
    retry:       (failCount, error) => {
      // Don't retry on 401 (handled globally) or 404
      if (error.status === 401 || error.status === 404) return false;
      return failCount < 2;
    },
  });

  return {
    summary:    query.data ?? null,
    isLoading:  query.isLoading,
    isFetching: query.isFetching,
    isError:    query.isError,
    error:      query.error,
    refetch:    query.refetch,
  };
}

// ─── Regenerate mutation ──────────────────────────────────────────────────────

export function useRegenerateSummary(date: string) {
  const queryClient = useQueryClient();

  return useMutation<DailySummary, ApiError>({
    mutationFn: () => regenerateSummary(date),
    onSuccess:  (data) => {
      queryClient.setQueryData<DailySummary>(summaryKeys.byDate(date), data);
    },
  });
}
