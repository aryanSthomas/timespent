// components/DomainBar.tsx
// Animated horizontal bar for a domain's time share

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  useColorScheme,
} from 'react-native';
import { Colors, categoryColors } from '../constants/Colors';
import { formatDuration, cleanDomain, percentage } from '../utils/format';

interface DomainBarProps {
  domain:       string;
  seconds:      number;
  totalSeconds: number;
  category:     string;
  rank:         number;
  /** Delay in ms before the bar animates in */
  delay?:       number;
}

export default function DomainBar({
  domain,
  seconds,
  totalSeconds,
  category,
  rank,
  delay = 0,
}: DomainBarProps) {
  const scheme   = useColorScheme() ?? 'light';
  const theme    = Colors[scheme];
  const styles   = makeStyles(theme);

  const pct         = percentage(seconds, totalSeconds);
  const barColor    = categoryColors[category] ?? categoryColors.other;
  const widthAnim   = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue:        1,
        duration:       300,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(widthAnim, {
        toValue:        pct,
        duration:       600,
        delay:          delay + 100,
        useNativeDriver: false,
      }),
    ]).start();
  }, [pct, delay, widthAnim, opacityAnim]);

  const animatedWidth = widthAnim.interpolate({
    inputRange:  [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View style={[styles.row, { opacity: opacityAnim }]}>
      {/* Rank */}
      <Text style={styles.rank}>{rank}</Text>

      {/* Domain label */}
      <View style={styles.labelWrap}>
        <View style={[styles.dot, { backgroundColor: barColor }]} />
        <Text style={styles.domain} numberOfLines={1}>
          {cleanDomain(domain)}
        </Text>
      </View>

      {/* Bar track */}
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.bar,
            { width: animatedWidth, backgroundColor: barColor },
          ]}
        />
      </View>

      {/* Duration */}
      <Text style={styles.duration}>{formatDuration(seconds)}</Text>
    </Animated.View>
  );
}

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    row: {
      flexDirection:  'row',
      alignItems:     'center',
      marginBottom:   10,
    },
    rank: {
      width:      18,
      fontSize:   12,
      fontWeight: '700',
      color:      theme.textMuted,
      textAlign:  'right',
      marginRight: 8,
    },
    labelWrap: {
      flexDirection: 'row',
      alignItems:    'center',
      width:         110,
      marginRight:   8,
    },
    dot: {
      width:        8,
      height:       8,
      borderRadius: 4,
      marginRight:  6,
    },
    domain: {
      flex:       1,
      fontSize:   13,
      color:      theme.text,
      fontWeight: '500',
    },
    track: {
      flex:            1,
      height:          8,
      borderRadius:    4,
      backgroundColor: theme.divider,
      overflow:        'hidden',
      marginRight:     8,
    },
    bar: {
      height:       8,
      borderRadius: 4,
    },
    duration: {
      width:      48,
      fontSize:   12,
      fontWeight: '600',
      color:      theme.textSecondary,
      textAlign:  'right',
    },
  });
}
