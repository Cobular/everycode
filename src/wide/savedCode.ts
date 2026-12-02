// The Editor is a modal over the wide layout, so it hands the code it saved to the shell here.
// The shell selects it in the list and shows it in the detail pane once the Editor has closed.
import type { Code } from '@/core';

let saved: Code | null = null;

/** Call before closing the Editor in the wide layout. */
export function handOffSavedCode(code: Code): void {
  saved = code;
}

/** The code the Editor handed off, once: later calls return null until the next save. */
export function takeSavedCode(): Code | null {
  const code = saved;
  saved = null;
  return code;
}
