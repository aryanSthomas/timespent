// constants/Colors.ts
// Light and dark theme design tokens for TimeSpent

export const palette = {
  indigo50:  '#EEF2FF',
  indigo100: '#E0E7FF',
  indigo200: '#C7D2FE',
  indigo400: '#818CF8',
  indigo500: '#6366F1',
  indigo600: '#4F46E5',
  indigo700: '#4338CA',

  slate50:   '#F8FAFC',
  slate100:  '#F1F5F9',
  slate200:  '#E2E8F0',
  slate300:  '#CBD5E1',
  slate400:  '#94A3B8',
  slate500:  '#64748B',
  slate600:  '#475569',
  slate700:  '#334155',
  slate800:  '#1E293B',
  slate900:  '#0F172A',

  emerald400: '#34D399',
  emerald500: '#10B981',
  amber400:   '#FBBF24',
  amber500:   '#F59E0B',
  rose400:    '#FB7185',
  rose500:    '#F43F5E',
  sky400:     '#38BDF8',
  sky500:     '#0EA5E9',
  violet400:  '#A78BFA',
  violet500:  '#8B5CF6',
  orange400:  '#FB923C',
  orange500:  '#F97316',
  pink400:    '#F472B6',
  pink500:    '#EC4899',

  white: '#FFFFFF',
  black: '#000000',
};

/** Domain category → color mapping */
export const categoryColors: Record<string, string> = {
  social:        palette.rose400,
  productivity:  palette.emerald400,
  entertainment: palette.violet400,
  news:          palette.sky400,
  shopping:      palette.amber400,
  education:     palette.indigo400,
  finance:       palette.emerald500,
  other:         palette.slate400,
};

export type ColorScheme = 'light' | 'dark';

export interface ThemeColors {
  background:        string;
  surface:           string;
  surfaceElevated:   string;
  border:            string;
  divider:           string;

  text:              string;
  textSecondary:     string;
  textMuted:         string;
  textInverse:       string;

  primary:           string;
  primaryLight:      string;
  primaryDark:       string;

  tabBar:            string;
  tabBarActive:      string;
  tabBarInactive:    string;

  card:              string;
  cardBorder:        string;

  success:           string;
  warning:           string;
  error:             string;
  info:              string;

  skeleton:          string;
  skeletonHighlight: string;

  statusBar:         'light' | 'dark';
}

export const Colors: Record<ColorScheme, ThemeColors> = {
  light: {
    background:        palette.slate50,
    surface:           palette.white,
    surfaceElevated:   palette.white,
    border:            palette.slate200,
    divider:           palette.slate100,

    text:              palette.slate900,
    textSecondary:     palette.slate500,
    textMuted:         palette.slate400,
    textInverse:       palette.white,

    primary:           palette.indigo500,
    primaryLight:      palette.indigo100,
    primaryDark:       palette.indigo700,

    tabBar:            palette.white,
    tabBarActive:      palette.indigo500,
    tabBarInactive:    palette.slate400,

    card:              palette.white,
    cardBorder:        palette.slate200,

    success:           palette.emerald500,
    warning:           palette.amber500,
    error:             palette.rose500,
    info:              palette.sky500,

    skeleton:          palette.slate200,
    skeletonHighlight: palette.slate100,

    statusBar: 'dark',
  },
  dark: {
    background:        palette.slate900,
    surface:           palette.slate800,
    surfaceElevated:   palette.slate700,
    border:            palette.slate700,
    divider:           palette.slate800,

    text:              palette.slate50,
    textSecondary:     palette.slate400,
    textMuted:         palette.slate500,
    textInverse:       palette.slate900,

    primary:           palette.indigo400,
    primaryLight:      '#1e1b4b',
    primaryDark:       palette.indigo200,

    tabBar:            palette.slate900,
    tabBarActive:      palette.indigo400,
    tabBarInactive:    palette.slate500,

    card:              palette.slate800,
    cardBorder:        palette.slate700,

    success:           palette.emerald400,
    warning:           palette.amber400,
    error:             palette.rose400,
    info:              palette.sky400,

    skeleton:          palette.slate700,
    skeletonHighlight: palette.slate600,

    statusBar: 'light',
  },
};
