// Tap to focus: asks the camera to focus on a point, and keeps the mark that shows where.
import { type RefObject, useEffect, useRef, useState } from 'react';

import type { Point, ScannerHandle } from './types';
import type { FocusPoint } from './ui/FocusMark';

/** The mark stays at least this long, so a quick focus can still be seen. */
const SHOWN_MS = 700;
/** A camera that has not said it focused by now is not going to. */
const GIVE_UP_MS = 2500;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useTapToFocus(scanner: RefObject<ScannerHandle | null>) {
  const [mark, setMark] = useState<FocusPoint | null>(null);
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current = -1;
    },
    []
  );

  const focusAt = async (at: Point) => {
    // Null where the camera cannot focus on a point: no mark for something that did not happen.
    const focusing = scanner.current?.focusAt(at);
    if (!focusing) return;
    const id = ++latest.current;
    setMark({ id, x: at.x, y: at.y, settled: false });
    await Promise.all([Promise.race([focusing.catch(() => {}), wait(GIVE_UP_MS)]), wait(SHOWN_MS)]);
    // A later tap has its own mark.
    if (latest.current === id) setMark((m) => m && { ...m, settled: true });
  };

  return { mark, focusAt };
}
