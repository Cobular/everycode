// Material 3 colours are Android only (see materialColors.android.ts). iOS and web use the
// fixed palette in ./palette.
import type { ThemeColors } from './palette';

export function useMaterialThemeColors(_scheme: 'light' | 'dark'): ThemeColors | null {
  return null;
}
