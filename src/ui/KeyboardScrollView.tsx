// The ScrollView for screens with text fields. react-native-keyboard-controller follows the
// software keyboard natively on iOS and Android: when a field gains focus, when focus moves to
// another field, and while a multiline field grows, it scrolls just enough to keep the line being
// typed above the keyboard, and it extends the scrollable area by the keyboard so the end of the
// content stays reachable. On web the library does nothing; the browser scrolls the focused field
// into view itself.
import { type Ref, useCallback, useEffect, useRef } from 'react';
import type { ScrollViewProps } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewProps,
  type KeyboardAwareScrollViewRef,
  KeyboardEvents,
  useFocusedInputHandler,
} from 'react-native-keyboard-controller';
import Reanimated from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Room between the top of the keyboard and the line being typed. */
const KEYBOARD_GAP = 16;
/** How long after the keyboard shows, or typing pauses, the line being typed is checked again. */
const SETTLE_MS = 600;

export type KeyboardScrollViewProps = KeyboardAwareScrollViewProps & {
  ref?: Ref<KeyboardAwareScrollViewRef>;
};

export function KeyboardScrollView({ ref, ...props }: KeyboardScrollViewProps) {
  const scroll = useRef<KeyboardAwareScrollViewRef | null>(null);
  const setRef = useCallback(
    (view: KeyboardAwareScrollViewRef | null) => {
      scroll.current = view;
      if (typeof ref === 'function') ref(view);
      else if (ref) ref.current = view;
    },
    [ref]
  );

  // The library scrolls as the keyboard animates and as the field grows, but it can stop short:
  // when a busy UI thread drops the keyboard's last frames, or when lines are typed or pasted
  // faster than the field reports its new height. So once things have settled (after the
  // keyboard shows, or when typing pauses) it is asked to scroll the rest of the way. Nothing
  // moves if the line is already clear; settling any sooner could catch the library's own scroll
  // halfway and overshoot.
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = useCallback(() => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => scroll.current?.assureFocusedInputVisible(), SETTLE_MS);
  }, []);
  useEffect(() => {
    const shown = KeyboardEvents.addListener('keyboardDidShow', settle);
    return () => {
      shown.remove();
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
  }, [settle]);
  useFocusedInputHandler(
    {
      onChangeText: () => {
        'worklet';
        scheduleOnRN(settle);
      },
    },
    [settle]
  );

  return (
    <KeyboardAwareScrollView
      ref={setRef}
      bottomOffset={KEYBOARD_GAP}
      keyboardShouldPersistTaps="handled"
      {...props}
    />
  );
}

// A list's rows swipe with a gesture-handler pan. On Android a plain ScrollView taking the touch
// no longer cancels it, so a scroll that drifts sideways opened a row (#46). Scrolling through
// gesture handler's ScrollView lets the list and the swipe arbitrate: whichever starts wins.
// (The cast: the prop is typed as a forwardRef component; this one takes `ref` as a prop.)
const GestureAnimatedScrollView = Reanimated.createAnimatedComponent(
  GestureScrollView
) as NonNullable<KeyboardAwareScrollViewProps['ScrollViewComponent']>;

/**
 * A list's `renderScrollComponent`: rows under the keyboard can still be scrolled to, and
 * swipeable rows don't take over the list's scrolling.
 */
export function renderKeyboardScrollView(props: ScrollViewProps) {
  return <KeyboardScrollView {...props} ScrollViewComponent={GestureAnimatedScrollView} />;
}
