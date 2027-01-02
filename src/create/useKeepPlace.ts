// Keeps the Editor's form where it was when the code leaves its column, or comes back to it: an
// unfolded or rotated device moves the code beside the form, and the field being typed in would
// scroll out of view.
import { useLayoutEffect, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

export function useKeepPlace(codeInColumn: boolean, topInset: number) {
  const scroll = useRef<KeyboardAwareScrollViewRef>(null);
  const offset = useRef(-Infinity);
  const codeHeight = useRef(0);
  const before = useRef(codeInColumn);
  const comingBack = useRef(false);

  const shift = (by: number) => {
    // At the top, it stays at the top.
    if (offset.current <= 1 - topInset) return;
    scroll.current?.scrollTo({ y: Math.max(-topInset, offset.current + by), animated: false });
  };

  useLayoutEffect(() => {
    if (before.current === codeInColumn) return;
    before.current = codeInColumn;
    comingBack.current = codeInColumn;
    if (!codeInColumn) shift(-codeHeight.current);
  });

  return {
    scrollProps: {
      ref: scroll,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
      // iOS: the top is above zero, under the header.
      scrollToOverflowEnabled: true,
    },
    onCodeLayout: (e: LayoutChangeEvent) => {
      codeHeight.current = e.nativeEvent.layout.height;
      if (!comingBack.current) return;
      comingBack.current = false;
      shift(codeHeight.current);
    },
  };
}
