// Works the theme out once for the whole app (see `useResolvedTheme`) and hands every screen the
// same object, so a theme change is the only thing that re-renders them.
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { type Theme, ThemeContext, useResolvedTheme } from './theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Android: the wallpaper (and so the Material You palette) can change while the app is away.
  const [, setResumed] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setResumed((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const resolved = useResolvedTheme();
  const key = `${resolved.scheme}|${Object.values(resolved.colors).join('|')}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the theme's whole content
  const theme = useMemo<Theme>(() => resolved, [key]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}
