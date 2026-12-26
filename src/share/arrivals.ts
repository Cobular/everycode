// What came in from another app, on its way to the screen: +native-intent reads it outside React
// and ShareHost opens it. A newer share replaces one that is still being read.
import type { Href } from 'expo-router';

export interface Arrival {
  /** What to open, over whatever is open. */
  href?: Href & string;
  /** Said at the foot of the screen. */
  notice?: string;
}

export type Incoming = { state: 'reading' } | { state: 'here'; arrival: Arrival } | null;

let incoming: Incoming = null;
let latest: unknown;
const listeners = new Set<() => void>();

function set(next: Incoming) {
  incoming = next;
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentIncoming(): Incoming {
  return incoming;
}

/** Hands ShareHost a share, or one that is still being read. */
export function deliver(reading: Promise<Arrival>): void {
  latest = reading;
  set({ state: 'reading' });
  void reading.then((arrival) => {
    if (latest === reading) set({ state: 'here', arrival });
  });
}

/** ShareHost has it. */
export function received(): void {
  latest = undefined;
  set(null);
}

// ---------------------------------------------------------------------------------------------
// On iOS nothing can be presented under Scan's result sheet, so Scan closes it first.

type Leave = (go: () => void) => void;
let leaveScreen: Leave | null = null;

/** The screen that has to put something away before another can open over it. */
export function onLeaving(leave: Leave): () => void {
  leaveScreen = leave;
  return () => {
    if (leaveScreen === leave) leaveScreen = null;
  };
}

/** Longer than a sheet takes to close. A share is never lost to one that doesn't say it has. */
const LEAVE_MAX_MS = 1000;

export function leaveFor(go: () => void): void {
  if (!leaveScreen) return go();
  let gone = false;
  const once = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    go();
  };
  const timer = setTimeout(once, LEAVE_MAX_MS);
  leaveScreen(once);
}
