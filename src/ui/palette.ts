/**
 * Colour tokens from DESIGN.md ("Visual system"). Pure data with no React Native imports, so
 * build scripts (scripts/make-icons.ts) can use it too. App code imports it via `@/ui/theme`.
 *
 * Codes are sacred: a code is always drawn dark on `codeTile` (white) in every theme, so no
 * theme token here is ever applied to a code itself.
 */
/** The one accent colour: iOS system blue. */
export const accent = '#007AFF';

/** The accent in dark mode: iOS system blue's dark variant, readable on black. */
export const accentDark = '#0A84FF';

/** `#RRGGBB` at `alpha` as an `rgba()` string. */
export function withAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ThemeColors {
  background: string;
  card: string;
  /** Control fill (light) / raised fill (dark). */
  controlFill: string;
  searchField: string;
  selectedSegment: string;
  text: string;
  secondaryText: string;
  /** Row values. */
  value: string;
  separator: string;
  /** Filled accent buttons, with `onAccent` text. */
  accent: string;
  onAccent: string;
  /** Accent text and icons: system blue, in its dark variant in dark mode. */
  accentText: string;
  /** Accent at 12% alpha. */
  accentTint: string;
  success: string;
  switchOn: string;
  destructive: string;
  /** The white tile every code sits on, in every theme. */
  codeTile: string;
}

export const lightColors: ThemeColors = {
  background: '#F2F2F7',
  card: '#FFFFFF',
  controlFill: '#EEEFF3',
  searchField: '#E3E3E8',
  // Not in DESIGN.md: the iOS light segmented control's selected segment.
  selectedSegment: '#FFFFFF',
  text: '#000000',
  secondaryText: '#6C6C70',
  value: '#3A3A3F',
  separator: '#E0E0E5',
  accent,
  onAccent: '#FFFFFF',
  accentText: accent,
  accentTint: withAlpha(accent, 0.12),
  success: '#1F7A3A',
  switchOn: '#34C759',
  destructive: '#D70015',
  codeTile: '#FFFFFF',
};

export const darkColors: ThemeColors = {
  background: '#000000',
  card: '#1C1C1E',
  controlFill: '#2C2C2E',
  searchField: '#2C2C2E',
  selectedSegment: '#636366',
  text: '#FFFFFF',
  secondaryText: '#98989F',
  value: '#C7C7CC',
  separator: '#38383A',
  accent: accentDark,
  onAccent: '#FFFFFF',
  accentText: accentDark,
  accentTint: withAlpha(accentDark, 0.16),
  // Not in DESIGN.md: iOS's dark system green, since #1F7A3A is unreadable on black.
  success: '#30D158',
  switchOn: '#34C759',
  destructive: '#FF6961',
  codeTile: '#FFFFFF',
};

/**
 * Dark mode inside a sheet on iOS: the system's elevated greys, one step lighter than the screen
 * behind, so the sheet stands off it. Light mode has no such step.
 */
export const elevatedDarkColors: ThemeColors = {
  ...darkColors,
  background: '#1C1C1E',
  card: '#2C2C2E',
  controlFill: '#3A3A3C',
  searchField: '#3A3A3C',
  separator: '#444446',
};

export const colors = { light: lightColors, dark: darkColors } as const;

/** Dark glass for controls on the camera (used with a blur). */
export const cameraGlass = 'rgba(40,40,44,0.55)';
