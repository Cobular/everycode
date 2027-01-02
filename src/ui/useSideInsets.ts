// Keeps a full-width screen's content clear of the left and right safe areas (DESIGN.md, "Layout
// and navigation"): the rail an iPhone Duo keeps the clock, the bar buttons and the tab bar in,
// or a camera cutout in landscape. Scroll views only inset their top and bottom by themselves.
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface SideInsets {
  paddingLeft: number;
  paddingRight: number;
  maxWidth?: number;
}

/**
 * Padding for a scroll view's content container. With `maxWidth`, a centred column of that
 * width, centred in what the insets leave.
 */
export function useSideInsets(maxWidth?: number): SideInsets {
  const { left, right } = useSafeAreaInsets();
  return {
    paddingLeft: left,
    paddingRight: right,
    ...(maxWidth === undefined ? null : { maxWidth: maxWidth + left + right }),
  };
}
