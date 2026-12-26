// The theme inside a sheet. On iOS a dark sheet uses the system's elevated greys (palette.ts), as
// SwiftUI's own lists do there. Android and web keep the screen's colours.
import { type ReactNode, useMemo } from 'react';
import { Platform } from 'react-native';

import { elevatedDarkColors } from './palette';
import { type Theme, ThemeContext, useTheme } from './theme';

export function SheetTheme({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const sheet = useMemo<Theme>(
    () =>
      Platform.OS === 'ios' && theme.scheme === 'dark'
        ? { ...theme, colors: elevatedDarkColors }
        : theme,
    [theme]
  );
  return <ThemeContext value={sheet}>{children}</ThemeContext>;
}
