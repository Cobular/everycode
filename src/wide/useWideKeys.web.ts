// Web: ⌘F (Ctrl+F) searches, ↑ and ↓ move through the library list, Enter opens Show code.
import { type RefObject, useEffect, useRef } from 'react';

import { LIBRARY_LIST_ID, type SearchInput } from '@/library/LibraryScreen';

import { type KeyTarget, type WideCommand, wideKeyCommand } from './model';

function classify(target: EventTarget | null, search: unknown): KeyTarget {
  if (!(target instanceof Element)) return 'list';
  if (target === search) return 'search';
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  ) {
    return 'text';
  }
  if (target.closest(`#${LIBRARY_LIST_ID}`)) return 'list';
  if (target.closest('button, a, [role="button"], [role="tab"], [role="switch"]')) {
    return 'control';
  }
  return 'list';
}

export function useWideKeys(
  onCommand: (command: WideCommand) => void,
  searchRef: RefObject<SearchInput | null>,
  enabled: boolean
): void {
  const latest = useRef(onCommand);
  useEffect(() => {
    latest.current = onCommand;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const command = wideKeyCommand({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        target: classify(e.target, searchRef.current),
      });
      if (!command) return;
      e.preventDefault();
      latest.current(command);
    };
    // Capture phase: a focused row is a <button>, which would otherwise take Enter as a click.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, searchRef]);
}
