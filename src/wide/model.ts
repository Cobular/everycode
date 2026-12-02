// The wide layout's state rules, kept free of React so they can be tested: which section a
// URL opens, how the arrow keys move through the list, and which keys do what.
import {
  type Code,
  type LibraryFilterId,
  libraryFilter,
  matchesFilter,
  matchesSearch,
} from '@/core';

/** What the main area shows: the camera, a code's detail, or Create. */
export type WideSection = 'scan' | 'library' | 'create';

export const SECTION_PATHS = {
  scan: '/',
  library: '/library',
  create: '/create',
} as const satisfies Record<WideSection, string>;

/** The section for the tab route in the URL (`/`, `/library`, `/create`). */
export function sectionForPath(pathname: string): WideSection {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/library') return 'library';
  if (path === '/create') return 'create';
  return 'scan';
}

/** Whether the URL is a tab route, not a screen over the shell (the Editor, Settings). */
export function isSectionPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  return (Object.values(SECTION_PATHS) as readonly string[]).includes(path);
}

/** The id `step` places from `current` in the list, clamped to its ends. */
export function stepSelection(
  ids: readonly string[],
  current: string | null,
  step: 1 | -1
): string | null {
  if (ids.length === 0) return null;
  const at = current === null ? -1 : ids.indexOf(current);
  if (at < 0) return step === 1 ? ids[0]! : ids[ids.length - 1]!;
  return ids[Math.min(ids.length - 1, Math.max(0, at + step))]!;
}

/** The code to open after `id` is removed: the next one down, else the one above. */
export function neighbourAfterRemoval(ids: readonly string[], id: string): string | null {
  const at = ids.indexOf(id);
  if (at < 0) return null;
  return ids[at + 1] ?? ids[at - 1] ?? null;
}

/** The filter that lists `code`: the current one if it does, else All. */
export function filterListing(code: Code, current: LibraryFilterId): LibraryFilterId {
  return matchesFilter(code, libraryFilter(current)) ? current : 'all';
}

/** Keep the search unless it would hide the saved code. */
export function searchListing(code: Code, current: string): string {
  return matchesSearch(code, current) ? current : '';
}

export type WideCommand = 'search' | 'next' | 'previous' | 'show';

/** Where a key press happened. */
export type KeyTarget =
  /** The library's search field. */
  | 'search'
  /** Any other text field (a name, notes): its keys are its own. */
  | 'text'
  /** A row of the library list, or no particular control. */
  | 'list'
  /** Any other button or control: Enter presses it. */
  | 'control';

export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  target: KeyTarget;
}

/**
 * The wide layout's keyboard (DESIGN.md, "Wide layout extras"): ⌘F (Ctrl+F) searches, ↑ and
 * ↓ move through the list, and Enter opens Show code for the selected code.
 */
export function wideKeyCommand(k: KeyPress): WideCommand | null {
  const command = k.metaKey || k.ctrlKey;
  if (command && !k.altKey && !k.shiftKey && k.key.toLowerCase() === 'f') return 'search';
  if (command || k.altKey || k.shiftKey) return null;
  if (k.target === 'text') return null;
  if (k.key === 'ArrowDown') return 'next';
  if (k.key === 'ArrowUp') return 'previous';
  if (k.key === 'Enter' && k.target === 'list') return 'show';
  return null;
}
