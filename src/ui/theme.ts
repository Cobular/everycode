/**
 * The visual system from DESIGN.md ("Visual system"): colours (./palette), shape and type.
 */
import { createContext, use } from 'react';
import { Platform, useColorScheme, type TextStyle } from 'react-native';

import type { ThemePreference } from '@/settings/model';
import { useSetting } from '@/settings/SettingsProvider';

import { useMaterialThemeColors } from './materialColors';
import { colors, type ThemeColors, withAlpha } from './palette';
import {
  type Emphasis,
  emphasisWeight,
  textStyle,
  type TextStyleName,
  type TypePlatform,
} from './type';

export * from './palette';
export type { Emphasis, TextStyleName } from './type';

export const radii = {
  /** iOS 26's inset grouped list measures 26; Material 3 Expressive's segmented list uses 20. */
  groupedCard: Platform.OS === 'android' ? 20 : 26,
  /** Concentric with the grouped card on iOS; Material's extra-large (28) on Android. */
  heroCard: Platform.OS === 'android' ? 28 : 26,
  resultSheet: 30,
  codeThumbnail: 10,
  tile: 20,
  /** Buttons are capsules. */
  capsule: 999,
} as const;

/** Grouped lists sit 16 from the screen edge, as the system's own do on both platforms. */
const SCREEN_MARGIN = 16;
/** Rows pad their text in from the card's edge: 20 in an iOS 26 list, 16 in a Material one. */
const ROW_PADDING = Platform.OS === 'android' ? 16 : 20;

export const spacing = {
  screenMargin: SCREEN_MARGIN,
  rowPadding: ROW_PADDING,
  /** A one-line row: 52 in an iOS 26 list, 56 in a Material 3 list. */
  rowMinHeight: Platform.OS === 'android' ? 56 : 52,
  /** Section headers and footers line up with the row text. */
  sectionHeaderInset: SCREEN_MARGIN + ROW_PADDING,
} as const;

/**
 * Grouped lists (DESIGN.md, "Shape"). iOS and web: one card with hairlines between rows.
 * Android: Material 3 Expressive's segmented list, where each row is its own surface, 2 apart,
 * with small inner corners and the card's radius on the outside.
 */
export const groupedList =
  Platform.OS === 'android'
    ? ({ segmented: true, rowGap: 2, innerRadius: 4 } as const)
    : ({ segmented: false, rowGap: 0, innerRadius: 0 } as const);

/**
 * Press feedback for a row: Material's ripple (the content colour at 10%) on Android, a fill
 * while pressed elsewhere. Spread `ripple` onto the Pressable and use `pressedFill` in its style.
 */
export function rowPressFeedback(colors: ThemeColors): {
  ripple: { android_ripple?: { color: string } };
  pressedFill: string | undefined;
} {
  return Platform.OS === 'android'
    ? { ripple: { android_ripple: { color: withAlpha(colors.text, 0.1) } }, pressedFill: undefined }
    : { ripple: {}, pressedFill: colors.controlFill };
}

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

/** Which type scale this platform uses: Apple's on iOS and web, Material 3 on Android. */
export const typePlatform: TypePlatform = Platform.OS === 'android' ? 'material' : 'apple';
/** iOS tracks SF Pro by size itself; everywhere else the scale's tracking is applied. */
const TRACK_SELF = Platform.OS !== 'ios';

/** A semantic text style on this platform. Prefer `<Txt>`, which also follows Dynamic Type. */
export function font(name: TextStyleName, emphasis: Emphasis = 'regular'): TextStyle {
  return textStyle(name, typePlatform, emphasis, TRACK_SELF);
}

/** The weight that emphasises text here: semibold on iOS and web, medium on Android. */
export const emphasized = emphasisWeight(typePlatform);

/** Named uses of the text styles (DESIGN.md, "Visual system" › Type). */
export const typography = {
  largeTitle: font('largeTitle', 'bold'),
  /** Detail's editable name. */
  detailTitle: font('title1', 'bold'),
  rowTitle: font('body'),
  body: font('body'),
  /** Secondary lines: `<format> · <type>`, times, footers. */
  secondary: font('footnote'),
  /** Grouped-list section headers (see SectionTitle): Headline on iOS, a medium label on Android. */
  sectionHeader: typePlatform === 'material' ? font('subheadline', 'emphasized') : font('headline'),
  /** Button labels: Body on iOS and web, Label Large on Android. */
  button:
    typePlatform === 'material'
      ? ({ fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1 } as TextStyle)
      : font('body'),
  /** The one filled button's label. */
  primaryButton:
    typePlatform === 'material'
      ? ({ fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1 } as TextStyle)
      : font('headline'),
  /** Monospace blocks: the footnote size in the system monospace. */
  mono: { fontSize: font('footnote').fontSize, fontFamily: monoFontFamily } as TextStyle,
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

/**
 * Works the theme out from Settings and the system. Only ThemeProvider calls this: on Android it
 * asks the system for the Material You palette, which is too slow to do in every component.
 */
export function useResolvedTheme(): Theme {
  const preference = useSetting('theme');
  const scheme = resolveScheme(preference, useColorScheme());
  // Android: Material 3 colour roles (Material You); null elsewhere.
  const material = useMaterialThemeColors(scheme);
  return { scheme, colors: material ?? colors[scheme] };
}

/** The theme ThemeProvider worked out, shared so reading it costs nothing. */
export const ThemeContext = createContext<Theme | null>(null);

const FALLBACK_THEME: Theme = { scheme: 'light', colors: colors.light };

/** The current theme: Settings → Appearance → Theme, following the system when set to System. */
export function useTheme(): Theme {
  return use(ThemeContext) ?? FALLBACK_THEME;
}

/** The camera screen's look: dark in both modes (DESIGN.md, "Dark mode"). */
export const scanTheme: Theme = { scheme: 'dark', colors: colors.dark };
