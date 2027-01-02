import { Platform, useWindowDimensions } from 'react-native';

import { isSplitWindow } from './breakpoint';

/** Whether the phone layout has room for two halves; updates live as a phone folds and unfolds. */
export function useIsSplit(): boolean {
  const { width, height } = useWindowDimensions();
  return isSplitWindow({ width, height }, Platform.OS);
}
