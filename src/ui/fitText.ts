import { Platform, type TextStyle } from 'react-native';

/**
 * Style for a text field in a scrolling form. Android's keeps a drag to itself when its text is
 * taller than it is, even by a pixel, and then the form can't be scrolled from it. So it grows
 * with the text size, and drops the space the font adds around a line, which React Native doesn't
 * measure.
 */
export function fitText(minHeight: number, fontScale: number): TextStyle | null {
  if (Platform.OS !== 'android') return null;
  return { minHeight: minHeight * Math.max(1, fontScale), includeFontPadding: false };
}
