// components/SessionItem.tsx
// Single browsing session row

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, categoryColors } from '../constants/Colors';
import { formatDuration, formatTime, cleanDomain } from '../utils/format';
import type { BrowsingSession } from '../services/api';

interface SessionItemProps {
  session:  BrowsingSession;
  showDomain?: boolean;
}

const CATEGORY_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  social:        'people-outline',
  productivity:  'briefcase-outline',
  entertainment: 'play-circle-outline',
  news:          'newspaper-outline',
  shopping:      'cart-outline',
  education:     'school-outline',
  finance:       'wallet-outline',
  other:         'globe-outline',
};

export default function SessionItem({ session, showDomain = false }: SessionItemProps) {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);

  const color = categoryColors[session.category] ?? categoryColors.other;
  const icon  = CATEGORY_ICONS[session.category] ?? 'globe-outline';

  const startTime = formatTime(session.started_at);
  const endTime   = formatTime(session.ended_at);
  const duration  = formatDuration(session.seconds);

  return (
    <View style={styles.row}>
      {/* Icon */}
      <View style={[styles.iconWrap, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>

      {/* Info */}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {session.title || cleanDomain(session.domain)}
        </Text>
        {showDomain && (
          <Text style={styles.domain} numberOfLines={1}>
            {cleanDomain(session.domain)}
          </Text>
        )}
        <Text style={styles.time}>
          {startTime} – {endTime}
        </Text>
      </View>

      {/* Duration */}
      <View style={styles.durationWrap}>
        <Text style={[styles.duration, { color }]}>{duration}</Text>
      </View>
    </View>
  );
}

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    row: {
      flexDirection:   'row',
      alignItems:      'center',
      paddingVertical: 10,
      paddingHorizontal: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.divider,
    },
    iconWrap: {
      width:        36,
      height:       36,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems:    'center',
      marginRight:   12,
    },
    info: {
      flex:  1,
      gap:   2,
    },
    title: {
      fontSize:   14,
      fontWeight: '600',
      color:      theme.text,
    },
    domain: {
      fontSize: 12,
      color:    theme.textMuted,
    },
    time: {
      fontSize: 12,
      color:    theme.textSecondary,
      marginTop: 1,
    },
    durationWrap: {
      marginLeft: 12,
    },
    duration: {
      fontSize:   13,
      fontWeight: '700',
    },
  });
}
