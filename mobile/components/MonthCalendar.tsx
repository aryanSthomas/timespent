// components/MonthCalendar.tsx
// Interactive monthly calendar showing daily time spent in each cell

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, type ThemeColors } from '../constants/Colors';
import { formatDuration, todayISO } from '../utils/format';

interface MonthCalendarProps {
  year:              number;
  monthIndex:        number; // 0-11
  selectedDate:      string; // YYYY-MM-DD
  dayMap:            Map<string, number>;
  monthTotalSeconds: number;
  isLoading:         boolean;
  onSelectDate:      (dateStr: string) => void;
  onPrevMonth:       () => void;
  onNextMonth:       () => void;
  canGoNextMonth:    boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatCellDuration(seconds: number): string {
  if (seconds <= 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h >= 1) return m > 0 ? `${h}h${m}m` : `${h}h`;
  if (m >= 1) return `${m}m`;
  return `${seconds}s`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export default function MonthCalendar({
  year,
  monthIndex,
  selectedDate,
  dayMap,
  monthTotalSeconds,
  isLoading,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  canGoNextMonth,
}: MonthCalendarProps) {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);
  const today  = todayISO();

  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth    = new Date(year, monthIndex + 1, 0).getDate();

  // Build padded grid cells (leading nulls + 1..daysInMonth + trailing nulls)
  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  // Split into rows of 7
  const weeks: Array<Array<number | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  return (
    <View style={styles.card}>
      {/* ── Month header ── */}
      <View style={styles.monthHeader}>
        <TouchableOpacity onPress={onPrevMonth} style={styles.arrowBtn}>
          <Ionicons name="chevron-back" size={18} color={theme.textSecondary} />
        </TouchableOpacity>

        <View style={styles.monthTitleWrap}>
          <Text style={styles.monthTitle}>
            {MONTH_NAMES[monthIndex]} {year}
          </Text>
          <Text style={styles.monthTotal}>
            {isLoading
              ? 'Loading month...'
              : monthTotalSeconds > 0
                ? `${formatDuration(monthTotalSeconds)} total`
                : 'No activity this month'}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onNextMonth}
          disabled={!canGoNextMonth}
          style={[styles.arrowBtn, !canGoNextMonth && styles.arrowDisabled]}
        >
          <Ionicons
            name="chevron-forward"
            size={18}
            color={canGoNextMonth ? theme.textSecondary : theme.textMuted}
          />
        </TouchableOpacity>
      </View>

      {/* ── Weekday headers ── */}
      <View style={styles.weekRow}>
        {WEEKDAYS.map(day => (
          <View key={day} style={styles.weekCell}>
            <Text style={styles.weekLabel}>{day}</Text>
          </View>
        ))}
      </View>

      {/* ── Calendar grid ── */}
      {weeks.map((week, wIdx) => (
        <View key={wIdx} style={styles.weekRow}>
          {week.map((dayNum, dIdx) => {
            if (dayNum === null) {
              return <View key={`empty-${wIdx}-${dIdx}`} style={styles.dayCell} />;
            }

            const dateStr    = `${year}-${pad2(monthIndex + 1)}-${pad2(dayNum)}`;
            const seconds    = dayMap.get(dateStr) ?? 0;
            const isSelected = dateStr === selectedDate;
            const isToday    = dateStr === today;
            const isFuture   = dateStr > today;

            // Intensity background based on daily seconds
            let cellBg: string = 'transparent';
            if (seconds >= 4 * 3600) {
              cellBg = scheme === 'dark' ? 'rgba(129, 140, 248, 0.36)' : 'rgba(99, 102, 241, 0.24)';
            } else if (seconds >= 1 * 3600) {
              cellBg = scheme === 'dark' ? 'rgba(129, 140, 248, 0.22)' : 'rgba(99, 102, 241, 0.14)';
            } else if (seconds > 0) {
              cellBg = scheme === 'dark' ? 'rgba(129, 140, 248, 0.11)' : 'rgba(99, 102, 241, 0.07)';
            }

            return (
              <TouchableOpacity
                key={dateStr}
                disabled={isFuture}
                onPress={() => onSelectDate(dateStr)}
                activeOpacity={0.7}
                style={[
                  styles.dayCell,
                  { backgroundColor: cellBg },
                  isSelected && styles.dayCellSelected,
                  isToday && !isSelected && styles.dayCellToday,
                  isFuture && styles.dayCellFuture,
                ]}
              >
                <Text
                  style={[
                    styles.dayNum,
                    isSelected && styles.dayNumSelected,
                    isToday && !isSelected && styles.dayNumToday,
                    isFuture && styles.dayNumFuture,
                  ]}
                >
                  {dayNum}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.dayTime,
                    seconds > 0 && styles.dayTimeActive,
                    isSelected && styles.dayTimeSelected,
                  ]}
                >
                  {seconds > 0 ? formatCellDuration(seconds) : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor:   theme.surface,
      borderRadius:      18,
      padding:           12,
      borderWidth:       1,
      borderColor:       theme.cardBorder,
      marginHorizontal:  20,
      marginBottom:      14,
    },
    monthHeader: {
      flexDirection:  'row',
      alignItems:     'center',
      justifyContent: 'space-between',
      marginBottom:   12,
    },
    arrowBtn: {
      padding:         8,
      borderRadius:    10,
      backgroundColor: theme.background,
      borderWidth:     1,
      borderColor:     theme.border,
    },
    arrowDisabled: {
      opacity: 0.35,
    },
    monthTitleWrap: {
      alignItems: 'center',
    },
    monthTitle: {
      fontSize:      16,
      fontWeight:    '800',
      color:         theme.text,
      letterSpacing: -0.3,
    },
    monthTotal: {
      fontSize:  12,
      color:     theme.primary,
      fontWeight: '600',
      marginTop: 2,
    },
    weekRow: {
      flexDirection: 'row',
      marginBottom:  4,
    },
    weekCell: {
      flex:       1,
      alignItems: 'center',
      paddingVertical: 4,
    },
    weekLabel: {
      fontSize:   11,
      fontWeight: '700',
      color:      theme.textMuted,
    },
    dayCell: {
      flex:           1,
      minHeight:      46,
      margin:         2,
      borderRadius:   10,
      alignItems:     'center',
      justifyContent: 'center',
      paddingVertical: 4,
      paddingHorizontal: 2,
      borderWidth:    1,
      borderColor:    'transparent',
    },
    dayCellSelected: {
      backgroundColor: theme.primary,
      borderColor:     theme.primaryDark,
    },
    dayCellToday: {
      borderColor: theme.primary,
    },
    dayCellFuture: {
      opacity: 0.3,
    },
    dayNum: {
      fontSize:   13,
      fontWeight: '700',
      color:      theme.text,
    },
    dayNumSelected: {
      color: '#FFFFFF',
    },
    dayNumToday: {
      color: theme.primary,
    },
    dayNumFuture: {
      color: theme.textMuted,
    },
    dayTime: {
      fontSize:  9,
      marginTop: 2,
      color:     theme.textMuted,
      fontWeight: '600',
    },
    dayTimeActive: {
      color: theme.primary,
    },
    dayTimeSelected: {
      color: 'rgba(255,255,255,0.92)',
    },
  });
}
