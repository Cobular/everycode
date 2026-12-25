// A value once it has stopped changing for a moment. Drawing a code takes longer than a
// keystroke, so the Editor draws between bursts of typing: a draw never holds up the next key,
// or Return's move to the next field.
import { useEffect, useState } from 'react';

/** Longer than the gap between two quick keystrokes, too short to be seen as a wait. */
export const SETTLE_MS = 180;

export function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}
