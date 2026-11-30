// app/(tabs)/dashboard.tsx
// Dashboard: greeting, total time, top-domain bars, AI summary, pull-to-refresh

import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  useColorScheme,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { useSummary, useRegenerateSummary } from '../../hooks/useSummary';
import { useSessions } from '../../hooks/useSessions';
import { Colors } from '../../constants/Colors';
import {
  formatDuration,
  formatDateLabel,
  getGreeting,
  getFirstName,
  todayISO,
} from '../../utils/format';
import DomainBar from '../../components/DomainBar';
import SummaryCard from '../../components/SummaryCard';

export default function DashboardScreen() {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);
  const today  = todayISO();

  const { user } = useAuth();
  const {
    summary,
    isLoading:  isSummaryLoading,
    isFetching: isSummaryFetching,
    refetch:    refetchSummary,
  } = useSummary({ date: today });

  const {
    byDomain,
    totalSeconds: liveTotalSeconds,
    isLoading:    isSessionsLoading,
    isFetching:   isSessionsFetching,
    refetch:      refetchSessions,
  } = useSessions({ date: today });

  const {
    mutate:     regenerate,
    isPending:  isRegenerating,
  } = useRegenerateSummary(today);

  const onRefresh = useCallback(() => {
    refetchSessions();
    refetchSummary();
  }, [refetchSessions, refetchSummary]);

  const isLoading     = isSummaryLoading && isSessionsLoading;
  const isFetching    = isSummaryFetching || isSessionsFetching;
  const totalSeconds  = liveTotalSeconds > 0 ? liveTotalSeconds : (summary?.total_seconds ?? 0);
  const domainStats   = (
    byDomain.length > 0
      ? byDomain.map(b => ({ domain: b.domain, seconds: b.seconds, category: b.category }))
      : (summary?.domain_stats ?? [])
  ).slice(0, 7);
  const aiSummary     = summary?.ai_summary ?? '';
  const generatedAt   = summary?.generated_at ?? null;
  const greeting      = getGreeting();
  const firstName     = getFirstName(user?.name ?? user?.email ?? '');
  const dateLabel     = formatDateLabel(new Date());

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={onRefresh}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting}, {firstName} 👋</Text>
            <Text style={styles.dateLabel}>{dateLabel}</Text>
          </View>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={onRefresh}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="sync-outline" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* ── Total time card ── */}
        <View style={styles.totalCard}>
          <View style={styles.totalLeft}>
            <Text style={styles.totalLabel}>Today's screen time</Text>
            {isLoading ? (
              <View style={[styles.totalSkeleton]} />
            ) : (
              <Text style={styles.totalTime}>
                {totalSeconds > 0 ? formatDuration(totalSeconds) : '—'}
              </Text>
            )}
            <Text style={styles.totalSub}>
              {domainStats.length > 0
                ? `Across ${domainStats.length} domain${domainStats.length !== 1 ? 's' : ''}`
                : 'No data yet'}
            </Text>
          </View>
          <View style={styles.totalIcon}>
            <Ionicons name="time-outline" size={32} color={theme.primary} />
          </View>
        </View>

        {/* ── Top domains ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Top domains</Text>
          {isLoading ? (
            // Skeleton bars
            Array.from({ length: 5 }).map((_, i) => (
              <View key={i} style={styles.skeletonBarRow}>
                <View style={[styles.skeletonBar, { width: `${80 - i * 12}%`, backgroundColor: theme.skeleton }]} />
              </View>
            ))
          ) : domainStats.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="globe-outline" size={28} color={theme.textMuted} />
              <Text style={styles.emptyText}>
                No browsing data for today yet.{'\n'}Sync your extension to get started.
              </Text>
            </View>
          ) : (
            domainStats.map((stat, index) => (
              <DomainBar
                key={stat.domain}
                domain={stat.domain}
                seconds={stat.seconds}
                totalSeconds={totalSeconds}
                category={stat.category}
                rank={index + 1}
                delay={index * 60}
              />
            ))
          )}
        </View>

        {/* ── AI Summary ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>AI Insights</Text>
          <SummaryCard
            markdown={aiSummary}
            isLoading={isSummaryLoading || isRegenerating}
            generatedAt={generatedAt}
            onRegenerate={() => regenerate()}
            isRegenerating={isRegenerating}
          />
        </View>

        <View style={styles.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.background,
    },
    scroll: {
      flex: 1,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 8,
    },
    header: {
      flexDirection:  'row',
      justifyContent: 'space-between',
      alignItems:     'flex-start',
      marginBottom:   20,
      marginTop:      8,
    },
    greeting: {
      fontSize:   22,
      fontWeight: '800',
      color:      theme.text,
      letterSpacing: -0.5,
    },
    dateLabel: {
      fontSize:  13,
      color:     theme.textSecondary,
      marginTop: 2,
    },
    refreshBtn: {
      padding: 4,
      marginTop: 4,
    },
    totalCard: {
      backgroundColor:  theme.primary,
      borderRadius:     20,
      padding:          20,
      flexDirection:    'row',
      alignItems:       'center',
      justifyContent:   'space-between',
      marginBottom:     24,
      shadowColor:      theme.primary,
      shadowOffset:     { width: 0, height: 6 },
      shadowOpacity:    0.3,
      shadowRadius:     12,
      elevation:        6,
    },
    totalLeft: {
      flex: 1,
    },
    totalLabel: {
      fontSize:  13,
      color:     'rgba(255,255,255,0.75)',
      fontWeight: '500',
    },
    totalTime: {
      fontSize:   36,
      fontWeight: '800',
      color:      '#fff',
      letterSpacing: -1,
      marginVertical: 4,
    },
    totalSkeleton: {
      height:          36,
      width:           120,
      borderRadius:    8,
      backgroundColor: 'rgba(255,255,255,0.3)',
      marginVertical:  4,
    },
    totalSub: {
      fontSize: 12,
      color:    'rgba(255,255,255,0.65)',
    },
    totalIcon: {
      width:          56,
      height:         56,
      borderRadius:   16,
      backgroundColor: 'rgba(255,255,255,0.2)',
      justifyContent: 'center',
      alignItems:     'center',
    },
    section: {
      marginBottom: 24,
    },
    sectionTitle: {
      fontSize:     16,
      fontWeight:   '700',
      color:        theme.text,
      marginBottom: 14,
      letterSpacing: -0.3,
    },
    skeletonBarRow: {
      marginBottom: 10,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.skeleton,
      overflow: 'hidden',
    },
    skeletonBar: {
      height: 8,
      borderRadius: 4,
    },
    emptyState: {
      alignItems:     'center',
      paddingVertical: 24,
      gap: 10,
    },
    emptyText: {
      fontSize:   13,
      color:      theme.textMuted,
      textAlign:  'center',
      lineHeight: 20,
    },
    bottomPad: {
      height: 24,
    },
  });
}
