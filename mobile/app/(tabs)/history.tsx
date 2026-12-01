// app/(tabs)/history.tsx
// History: date picker + sessions grouped by domain

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  useColorScheme,
  Platform,
  RefreshControl,
  SectionList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSessions, type SessionsByDomain } from '../../hooks/useSessions';
import { Colors, categoryColors } from '../../constants/Colors';
import {
  toISODateString,
  formatDuration,
  formatDateLabel,
  cleanDomain,
  todayISO,
} from '../../utils/format';
import SessionItem from '../../components/SessionItem';
import type { BrowsingSession } from '../../services/api';

export default function HistoryScreen() {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [showPicker,   setShowPicker]   = useState(false);

  const dateStr = toISODateString(selectedDate);
  const isToday = dateStr === todayISO();

  const { byDomain, totalSeconds, isLoading, isFetching, refetch } =
    useSessions({ date: dateStr });

  const onDateChange = useCallback(
    (_event: DateTimePickerEvent, date?: Date) => {
      setShowPicker(Platform.OS === 'ios');
      if (date) setSelectedDate(date);
    },
    [],
  );

  function goToPrevDay() {
    setSelectedDate(d => {
      const prev = new Date(d);
      prev.setDate(prev.getDate() - 1);
      return prev;
    });
  }

  function goToNextDay() {
    if (isToday) return; // Don't go past today
    setSelectedDate(d => {
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      return next;
    });
  }

  // SectionList data: each section = one domain group
  const sections = byDomain.map(group => ({
    domain:   group.domain,
    category: group.category,
    seconds:  group.seconds,
    data:     group.sessions,
  }));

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
      <SessionItem session={item} showDomain={false} />
    ),
    [],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>History</Text>
      </View>

      {/* ── Date navigator ── */}
      <View style={styles.dateNav}>
        <TouchableOpacity onPress={goToPrevDay} style={styles.navBtn}>
          <Ionicons name="chevron-back" size={20} color={theme.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.datePill}
          onPress={() => setShowPicker(true)}
        >
          <Ionicons name="calendar-outline" size={15} color={theme.primary} />
          <Text style={styles.dateText}>
            {isToday ? 'Today' : formatDateLabel(selectedDate)}
          </Text>
          <Ionicons name="chevron-down" size={13} color={theme.primary} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={goToNextDay}
          style={[styles.navBtn, isToday && styles.navBtnDisabled]}
          disabled={isToday}
        >
          <Ionicons
            name="chevron-forward"
            size={20}
            color={isToday ? theme.textMuted : theme.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* ── Inline date picker (iOS) / modal (Android) ── */}
      {showPicker && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          maximumDate={new Date()}
          onChange={onDateChange}
          themeVariant={scheme}
          style={styles.picker}
        />
      )}

      {/* ── Summary strip ── */}
      {!isLoading && sections.length > 0 && (
        <View style={styles.summaryStrip}>
          <Text style={styles.summaryText}>
            {formatDuration(totalSeconds)} · {sections.length} domain{sections.length !== 1 ? 's' : ''}
          </Text>
        </View>
      )}

      {/* ── Sessions list ── */}
      {isLoading ? (
        // Skeleton list
        <View style={styles.skeletonWrap}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View key={i} style={styles.skeletonItem}>
              <View style={[styles.skeletonCircle, { backgroundColor: theme.skeleton }]} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={[styles.skeletonLine, { width: '70%', backgroundColor: theme.skeleton }]} />
                <View style={[styles.skeletonLine, { width: '45%', backgroundColor: theme.skeleton }]} />
              </View>
            </View>
          ))}
        </View>
      ) : sections.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="calendar-outline" size={40} color={theme.textMuted} />
          <Text style={styles.emptyTitle}>No sessions found</Text>
          <Text style={styles.emptyText}>
            {isToday
              ? 'Start browsing and sync your extension to see data here.'
              : 'No browsing data was recorded on this day.'}
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && !isLoading}
              onRefresh={() => { void refetch(); }}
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

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop:        12,
      paddingBottom:     8,
    },
    headerTitle: {
      fontSize:   24,
      fontWeight: '800',
      color:      theme.text,
      letterSpacing: -0.5,
    },
    dateNav: {
      flexDirection:    'row',
      alignItems:       'center',
      justifyContent:   'space-between',
      paddingHorizontal: 16,
      paddingVertical:   8,
    },
    navBtn: {
      padding:      8,
      borderRadius: 10,
      backgroundColor: theme.surface,
      borderWidth:  1,
      borderColor:  theme.border,
    },
    navBtnDisabled: {
      opacity: 0.4,
    },
    datePill: {
      flexDirection:  'row',
      alignItems:     'center',
      gap:            6,
      paddingVertical: 8,
      paddingHorizontal: 14,
      backgroundColor: theme.primaryLight,
      borderRadius:   24,
    },
    dateText: {
      fontSize:   14,
      fontWeight: '700',
      color:      theme.primary,
    },
    picker: {
      marginHorizontal: 16,
    },
    summaryStrip: {
      marginHorizontal:  20,
      marginBottom:       8,
      paddingVertical:    6,
      paddingHorizontal: 12,
      backgroundColor:   theme.surface,
      borderRadius:      10,
      borderWidth:       1,
      borderColor:       theme.border,
      alignSelf:         'flex-start',
    },
    summaryText: {
      fontSize:   13,
      fontWeight: '600',
      color:      theme.textSecondary,
    },
    listContent: {
      paddingHorizontal: 20,
      paddingBottom:     32,
    },
    sectionHeader: {
      flexDirection:    'row',
      alignItems:       'center',
      paddingVertical:  10,
      paddingHorizontal: 12,
      backgroundColor:  theme.surface,
      borderRadius:     12,
      marginTop:        8,
      borderWidth:      1,
      borderColor:      theme.cardBorder,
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
      paddingTop: 8,
      gap: 4,
    },
    skeletonItem: {
      flexDirection: 'row',
      alignItems:    'center',
      paddingVertical: 10,
      gap: 12,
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
      flex:           1,
      alignItems:     'center',
      justifyContent: 'center',
      padding:        32,
      gap:            12,
    },
    emptyTitle: {
      fontSize:   17,
      fontWeight: '700',
      color:      theme.textSecondary,
    },
    emptyText: {
      fontSize:   14,
      color:      theme.textMuted,
      textAlign:  'center',
      lineHeight: 20,
    },
  });
}
