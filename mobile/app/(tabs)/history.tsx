// app/(tabs)/history.tsx
// History: interactive monthly calendar showing time spent per day + selected day's sessions

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
  RefreshControl,
  SectionList,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSessions, useCalendar } from '../../hooks/useSessions';
import { Colors, categoryColors, type ThemeColors } from '../../constants/Colors';
import {
  fromISODateString,
  formatDuration,
  formatDateLabel,
  cleanDomain,
  todayISO,
} from '../../utils/format';
import SessionItem from '../../components/SessionItem';
import MonthCalendar from '../../components/MonthCalendar';
import type { BrowsingSession } from '../../services/api';

function formatMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export default function HistoryScreen() {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);

  const now = new Date();
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayISO());
  const [calYear, setCalYear]                 = useState<number>(now.getFullYear());
  const [calMonthIndex, setCalMonthIndex]     = useState<number>(now.getMonth());

  const monthKey = formatMonthKey(calYear, calMonthIndex);
  const today    = todayISO();
  const isToday  = selectedDateStr === today;
  const canGoNextMonth =
    calYear < now.getFullYear() ||
    (calYear === now.getFullYear() && calMonthIndex < now.getMonth());

  const {
    dayMap,
    monthTotalSeconds,
    isLoading:  isCalLoading,
    isFetching: isCalFetching,
    refetch:    refetchCal,
  } = useCalendar(monthKey);

  const {
    byDomain,
    totalSeconds,
    isLoading,
    isFetching,
    refetch: refetchSessions,
  } = useSessions({ date: selectedDateStr });

  const onRefresh = useCallback(() => {
    void refetchCal();
    void refetchSessions();
  }, [refetchCal, refetchSessions]);

  function goToPrevMonth() {
    if (calMonthIndex === 0) {
      setCalYear(y => y - 1);
      setCalMonthIndex(11);
    } else {
      setCalMonthIndex(m => m - 1);
    }
  }

  function goToNextMonth() {
    if (!canGoNextMonth) return;
    if (calMonthIndex === 11) {
      setCalYear(y => y + 1);
      setCalMonthIndex(0);
    } else {
      setCalMonthIndex(m => m + 1);
    }
  }

  const sections = byDomain.map(group => ({
    domain:   group.domain,
    category: group.category,
    seconds:  group.seconds,
    data:     group.sessions,
  }));

  const selectedDateObj = fromISODateString(selectedDateStr);
  const selectedLabel   = isToday ? 'Today' : formatDateLabel(selectedDateObj);

  const renderSectionHeader = useCallback(
    ({ section }: { section: (typeof sections)[number] }) => {
      const color = categoryColors[section.category] ?? categoryColors.other;
      return (
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionDot, { backgroundColor: color }]} />
          <Text style={styles.sectionDomain} numberOfLines={1}>
            {cleanDomain(section.domain)}
          </Text>
          <Text style={[styles.sectionDuration, { color }]}>
            {formatDuration(section.seconds)}
          </Text>
        </View>
      );
    },
    [styles],
  );

  const renderItem = useCallback(
    ({ item }: { item: BrowsingSession }) => (
      <View style={styles.sessionWrap}>
        <SessionItem session={item} showDomain={false} />
      </View>
    ),
    [styles],
  );

  const calendarHeader = (
    <View>
      <MonthCalendar
        year={calYear}
        monthIndex={calMonthIndex}
        selectedDate={selectedDateStr}
        dayMap={dayMap}
        monthTotalSeconds={monthTotalSeconds}
        isLoading={isCalLoading}
        onSelectDate={setSelectedDateStr}
        onPrevMonth={goToPrevMonth}
        onNextMonth={goToNextMonth}
        canGoNextMonth={canGoNextMonth}
      />

      <View style={styles.dayDetailHeader}>
        <Text style={styles.dayDetailTitle}>{selectedLabel}</Text>
        {!isLoading && sections.length > 0 && (
          <View style={styles.summaryStrip}>
            <Text style={styles.summaryText}>
              {formatDuration(totalSeconds)} · {sections.length} site{sections.length !== 1 ? 's' : ''}
            </Text>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Calendar</Text>
      </View>

      {isLoading ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetching || isCalFetching}
              onRefresh={onRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
        >
          {calendarHeader}
          <View style={styles.skeletonWrap}>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={styles.skeletonItem}>
                <View style={[styles.skeletonCircle, { backgroundColor: theme.skeleton }]} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={[styles.skeletonLine, { width: '70%', backgroundColor: theme.skeleton }]} />
                  <View style={[styles.skeletonLine, { width: '45%', backgroundColor: theme.skeleton }]} />
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : sections.length === 0 ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetching || isCalFetching}
              onRefresh={onRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
        >
          {calendarHeader}
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={36} color={theme.textMuted} />
            <Text style={styles.emptyTitle}>No sessions on {selectedLabel}</Text>
            <Text style={styles.emptyText}>
              {isToday
                ? 'Browse websites and sync your extension to see activity here.'
                : 'Tap any highlighted day on the calendar to view its details.'}
            </Text>
          </View>
        </ScrollView>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          ListHeaderComponent={calendarHeader}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={(isFetching && !isLoading) || isCalFetching}
              onRefresh={onRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
          SectionSeparatorComponent={() => <View style={{ height: 8 }} />}
        />
      )}
    </SafeAreaView>
  );
}

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop:        12,
      paddingBottom:     10,
    },
    headerTitle: {
      fontSize:      24,
      fontWeight:    '800',
      color:         theme.text,
      letterSpacing: -0.5,
    },
    dayDetailHeader: {
      flexDirection:     'row',
      alignItems:        'center',
      justifyContent:    'space-between',
      paddingHorizontal: 20,
      marginBottom:      8,
    },
    dayDetailTitle: {
      fontSize:   16,
      fontWeight: '700',
      color:      theme.text,
    },
    summaryStrip: {
      paddingVertical:   5,
      paddingHorizontal: 10,
      backgroundColor:   theme.surface,
      borderRadius:      10,
      borderWidth:       1,
      borderColor:       theme.border,
    },
    summaryText: {
      fontSize:   12,
      fontWeight: '600',
      color:      theme.textSecondary,
    },
    listContent: {
      paddingBottom: 32,
    },
    sessionWrap: {
      paddingHorizontal: 20,
    },
    sectionHeader: {
      flexDirection:     'row',
      alignItems:        'center',
      paddingVertical:   10,
      paddingHorizontal: 12,
      marginHorizontal:  20,
      backgroundColor:   theme.surface,
      borderRadius:      12,
      marginTop:         8,
      borderWidth:       1,
      borderColor:       theme.cardBorder,
    },
    sectionDot: {
      width:        10,
      height:       10,
      borderRadius: 5,
      marginRight:  8,
    },
    sectionDomain: {
      flex:       1,
      fontSize:   14,
      fontWeight: '700',
      color:      theme.text,
    },
    sectionDuration: {
      fontSize:   13,
      fontWeight: '700',
    },
    skeletonWrap: {
      paddingHorizontal: 20,
      paddingTop:        8,
      gap:               4,
    },
    skeletonItem: {
      flexDirection:   'row',
      alignItems:      'center',
      paddingVertical: 10,
      gap:             12,
    },
    skeletonCircle: {
      width:        36,
      height:       36,
      borderRadius: 10,
    },
    skeletonLine: {
      height:       12,
      borderRadius: 6,
    },
    emptyState: {
      alignItems:     'center',
      justifyContent: 'center',
      padding:        32,
      gap:            10,
    },
    emptyTitle: {
      fontSize:   16,
      fontWeight: '700',
      color:      theme.textSecondary,
    },
    emptyText: {
      fontSize:   13,
      color:      theme.textMuted,
      textAlign:  'center',
      lineHeight: 20,
    },
  });
}
