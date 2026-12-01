import { Platform, useWindowDimensions } from 'react-native';

import { isWideWindow } from './breakpoint';

/** Whether to show the wide layout; updates live as the window is resized or rotated. */
export function useIsWide(): boolean {
  const { width, height } = useWindowDimensions();
  return isWideWindow({ width, height }, Platform.OS);
}
