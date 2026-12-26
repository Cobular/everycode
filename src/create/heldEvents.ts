// Hands the events of an .ics file to the list, which is a route: they are held in memory, not
// written into its URL.
import type { EventChoice } from '@/core';

let held: readonly EventChoice[] = [];

export function holdFileEvents(choices: readonly EventChoice[]): void {
  held = choices;
}

export function heldFileEvents(): readonly EventChoice[] {
  return held;
}
