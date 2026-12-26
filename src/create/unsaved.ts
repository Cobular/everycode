// Whether leaving the Editor would lose anything (DESIGN.md, "Editor": Cancel asks first).
import type { EditorState } from '@/core';

/** `opened` is the state the Editor opened with. */
export function hasUnsavedChanges(opened: EditorState, now: EditorState): boolean {
  if (now === opened) return false;
  if (now.name !== opened.name || now.payload !== opened.payload) return true;
  // A half-filled form can have no payload yet (a password without a network name).
  for (const [key, value] of Object.entries(now.fields)) {
    if (typeof value === 'string' && value !== opened.fields[key] && value !== '') return true;
  }
  // A new code with nothing typed has nothing to lose but its options.
  if (now.mode === 'new') return false;
  return now.format !== opened.format || !sameOptions(opened.options, now.options);
}

function sameOptions(a: EditorState['options'], b: EditorState['options']): boolean {
  return (Object.keys(a) as (keyof typeof a)[]).every((k) => a[k] === b[k]);
}
