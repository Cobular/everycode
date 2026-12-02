// Android colours (DESIGN.md, "Colour, Android"): Material 3 colour roles from the user's
// wallpaper (Material You) on Android 12 and later, seeded from the accent on older versions.
// Codes still sit on a white tile.
import { isDynamicColorAvailable, useMaterialColors } from '@expo/ui/jetpack-compose';

import { accent, type ThemeColors } from './palette';

export function useMaterialThemeColors(scheme: 'light' | 'dark'): ThemeColors | null {
  const m = useMaterialColors({
    colorScheme: scheme,
    ...(isDynamicColorAvailable ? {} : { seedColor: accent }),
  });
  const light = scheme === 'light';
  return {
    background: light ? m.surfaceContainer : m.surface,
    card: light ? m.surfaceContainerLowest : m.surfaceContainerHigh,
    controlFill: m.surfaceContainerHighest,
    searchField: m.surfaceContainerHigh,
    selectedSegment: m.secondaryContainer,
    text: m.onSurface,
    secondaryText: m.onSurfaceVariant,
    value: m.onSurfaceVariant,
    separator: m.outlineVariant,
    accent: m.primary,
    onAccent: m.onPrimary,
    accentText: m.primary,
    accentTint: m.primaryContainer,
    success: light ? '#1F7A3A' : '#30D158',
    switchOn: m.primary,
    destructive: m.error,
    codeTile: '#FFFFFF',
  };
}
