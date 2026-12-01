/**
 * The visual system from DESIGN.md ("Visual system"): colours (./palette), shape and type.
 */
import { Platform, useColorScheme, type TextStyle } from 'react-native';

import type { ThemePreference } from '@/settings/model';
import { useSetting } from '@/settings/SettingsProvider';

import { colors, type ThemeColors } from './palette';

export * from './palette';

export const radii = {
  groupedCard: 20,
  heroCard: 24,
  resultSheet: 30,
  codeThumbnail: 10,
  tile: 20,
  /** Buttons are capsules. */
  capsule: 999,
} as const;

export const spacing = {
  screenMargin: 16,
  sectionHeaderInset: 32,
} as const;

export const glass = {
  tabBar: { width: 300, height: 62, bottomOffset: 24 },
  topBarButton: 36,
} as const;

/** The system monospace (SF Mono on Apple platforms). */
export const monoFontFamily = Platform.select({
  ios: 'ui-monospace',
  web: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
  default: 'monospace',
});

export const typography = {
  largeTitle: { fontSize: 34, fontWeight: '700' },
  detailTitle: { fontSize: 28, fontWeight: '700' },
  rowTitle: { fontSize: 16, fontWeight: '500' },
  body: { fontSize: 16, fontWeight: '400' },
  secondary: { fontSize: 13, fontWeight: '400' },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '400',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tabLabel: { fontSize: 10, fontWeight: '600' },
  /** Monospace blocks run 12.5–13.5; 13 is the default. */
  mono: { fontSize: 13, fontFamily: monoFontFamily },
} as const satisfies Record<string, TextStyle>;

export type ColorSchemeName = 'light' | 'dark';

export interface Theme {
  scheme: ColorSchemeName;
  colors: ThemeColors;
}

/** The scheme to use: the Settings theme unless it is System, then the system appearance. */
export function resolveScheme(
  preference: ThemePreference,
  system: string | null | undefined
): ColorSchemeName {
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

/** The current theme: Settings → Appearance → Theme, following the system when set to System. */
export function useTheme(): Theme {
  const preference = useSetting('theme');
  const scheme = resolveScheme(preference, useColorScheme());
  return { scheme, colors: colors[scheme] };
}

/** The camera screen's look: dark in both modes (DESIGN.md, "Dark mode"). */
export const scanTheme: Theme = { scheme: 'dark', colors: colors.dark };
