// components/SummaryCard.tsx
// AI summary markdown card with skeleton loader

import React, { useRef, useEffect, Component, type ReactNode } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  useColorScheme,
  TouchableOpacity,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';

class MarkdownErrorBoundary extends Component<
  { fallbackText: string; textColor: string; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <Text style={{ color: this.props.textColor, fontSize: 14, lineHeight: 22 }}>
          {this.props.fallbackText}
        </Text>
      );
    }
    return this.props.children;
  }
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonLine({
  width = '100%',
  height = 14,
  style,
}: {
  width?: string | number;
  height?: number;
  style?: object;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 800, useNativeDriver: false }),
        Animated.timing(anim, { toValue: 0, duration: 800, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  const bgColor = anim.interpolate({
    inputRange:  [0, 1],
    outputRange: [theme.skeleton, theme.skeletonHighlight],
  });

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: 6, backgroundColor: bgColor, marginBottom: 8 },
        style,
      ]}
    />
  );
}

function SummarySkeleton() {
  return (
    <View style={{ gap: 0 }}>
      <SkeletonLine width="45%" height={16} style={{ marginBottom: 12 }} />
      <SkeletonLine width="100%" />
      <SkeletonLine width="92%" />
      <SkeletonLine width="88%" />
      <SkeletonLine width="96%" />
      <SkeletonLine width="75%" />
      <SkeletonLine width="100%" style={{ marginTop: 8 }} />
      <SkeletonLine width="83%" />
    </View>
  );
}

// ─── SummaryCard ──────────────────────────────────────────────────────────────

interface SummaryCardProps {
  markdown:    string | null | undefined;
  isLoading:   boolean;
  generatedAt: string | null | undefined;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

export default function SummaryCard({
  markdown,
  isLoading,
  generatedAt,
  onRegenerate,
  isRegenerating = false,
}: SummaryCardProps) {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];
  const styles = makeStyles(theme);

  const isEmpty = !markdown || markdown.trim().length === 0;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="sparkles" size={16} color={theme.primary} />
          <Text style={styles.headerTitle}>AI Summary</Text>
        </View>
        {!isLoading && onRegenerate && (
          <TouchableOpacity
            onPress={onRegenerate}
            disabled={isRegenerating}
            style={styles.regenBtn}
          >
            <Ionicons
              name={isRegenerating ? 'sync' : 'refresh-outline'}
              size={15}
              color={theme.primary}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Content */}
      {isLoading ? (
        <SummarySkeleton />
      ) : isEmpty ? (
        <View style={styles.empty}>
          <Ionicons name="cloud-offline-outline" size={32} color={theme.textMuted} />
          <Text style={styles.emptyTitle}>No summary yet</Text>
          <Text style={styles.emptyText}>
            Sync your browser extension and visit some sites — your AI summary will appear here.
          </Text>
        </View>
      ) : (
        <MarkdownErrorBoundary fallbackText={markdown!} textColor={theme.text}>
          <Markdown style={markdownStyles(theme)}>{markdown!}</Markdown>
        </MarkdownErrorBoundary>
      )}

      {/* Footer */}
      {generatedAt && !isLoading && !isEmpty && (
        <Text style={styles.genAt}>
          Generated {new Date(generatedAt).toLocaleTimeString('en-US', {
            hour:   'numeric',
            minute: '2-digit',
          })}
        </Text>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      marginTop: 16,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.text,
    },
    regenBtn: {
      padding: 4,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 20,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    emptyText: {
      fontSize: 13,
      color: theme.textMuted,
      textAlign: 'center',
      lineHeight: 18,
    },
    genAt: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 10,
      textAlign: 'right',
    },
  });
}

function markdownStyles(theme: typeof Colors.light) {
  return {
    body: {
      color:      theme.text,
      fontSize:   14,
      lineHeight: 22,
    },
    heading1: {
      fontSize:     18,
      fontWeight:   '700' as const,
      color:        theme.text,
      marginBottom: 8,
      marginTop:    4,
    },
    heading2: {
      fontSize:     16,
      fontWeight:   '700' as const,
      color:        theme.text,
      marginBottom: 6,
      marginTop:    4,
    },
    heading3: {
      fontSize:     15,
      fontWeight:   '600' as const,
      color:        theme.text,
      marginBottom: 4,
    },
    strong: {
      fontWeight: '700' as const,
      color:      theme.text,
    },
    em: {
      fontStyle: 'italic' as const,
      color:     theme.textSecondary,
    },
    bullet_list: {
      marginBottom: 8,
    },
    list_item: {
      marginBottom: 4,
    },
    code_inline: {
      backgroundColor: theme.primaryLight,
      color:           theme.primary,
      borderRadius:    4,
      paddingHorizontal: 4,
      fontSize:        13,
    },
    fence: {
      backgroundColor: theme.background,
      borderRadius:    8,
      padding:         12,
      marginVertical:  8,
    },
    blockquote: {
      backgroundColor: theme.primaryLight,
      borderLeftColor: theme.primary,
      borderLeftWidth: 3,
      paddingHorizontal: 12,
      paddingVertical:   8,
      borderRadius:    4,
      marginVertical:  8,
    },
  };
}
