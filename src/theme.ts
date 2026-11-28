// Design tokens for the whole app (dark, graphite + signal orange).
// Screens use these directly; react-native-paper components get them via paperTheme.
import { MD3DarkTheme, configureFonts } from 'react-native-paper';
import { DarkTheme as NavDarkTheme } from 'expo-router';
import type { TextStyle } from 'react-native';

export const colors = {
  bg: '#0F1114',
  surface: '#181B20',
  surfaceRaised: '#1B1F25',
  surfaceSunken: '#14171B',
  chip: '#23272E',
  border: '#2A2F37',
  divider: '#23272E',
  text: '#EEF0F3',
  textSoft: '#C9CFD6',
  muted: '#9AA3AE',
  accent: '#FF8A3D',
  accentSoft: '#FFB48A',
  onAccent: '#1A0F08',
  ok: '#7FE0C9',
  okBg: '#16241F',
  okBorder: '#2E5047',
  warn: '#F2B33D',
  warnBg: '#2C2412',
  dangerBg: '#2A1A14',
  dangerBorder: '#5A2E1C',
  danger: '#FF8A8A',
  dangerStrongBorder: '#4A2626',
  // Category colours (fuel / service / gear / other)
  fuel: '#FF8A3D',
  fuelBg: '#33241A',
  service: '#5BA8FF',
  serviceBg: '#172433',
  gear: '#B39DFF',
  gearBg: '#241D38',
  other: '#7FE0C9',
  otherBg: '#16241F',
} as const;

export const radius = { sm: 10, md: 14, lg: 18, xl: 22, pill: 999 } as const;

export const fonts = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'SpaceGrotesk_600SemiBold',
  displayBold: 'SpaceGrotesk_700Bold',
} as const;

/** Text style shortcuts. Numbers use tabular figures so columns line up. */
export const type = {
  title: { fontFamily: fonts.displayBold, fontSize: 26, letterSpacing: -0.5, color: colors.text },
  h2: { fontFamily: fonts.displayBold, fontSize: 20, color: colors.text },
  section: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.text },
  strong: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  small: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  label: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted },
  number: { fontFamily: fonts.display, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export const paperTheme = {
  ...MD3DarkTheme,
  roundness: 3,
  fonts: configureFonts({ config: { fontFamily: fonts.body } }),
  colors: {
    ...MD3DarkTheme.colors,
    primary: colors.accent,
    onPrimary: colors.onAccent,
    primaryContainer: '#3A2416',
    onPrimaryContainer: colors.accentSoft,
    secondary: colors.service,
    background: colors.bg,
    surface: colors.surface,
    surfaceVariant: colors.chip,
    onSurface: colors.text,
    onSurfaceVariant: colors.muted,
    outline: colors.border,
    outlineVariant: colors.divider,
    error: colors.danger,
    elevation: {
      ...MD3DarkTheme.colors.elevation,
      level0: 'transparent',
      level1: colors.surface,
      level2: colors.surfaceRaised,
      level3: colors.surfaceRaised,
      level4: colors.surfaceRaised,
      level5: colors.surfaceRaised,
    },
  },
};

export const navTheme = {
  ...NavDarkTheme,
  colors: { ...NavDarkTheme.colors, background: colors.bg, card: colors.surfaceSunken, border: colors.border, primary: colors.accent, text: colors.text },
};
