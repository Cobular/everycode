// Hands imported text to the Editor's route without putting it in the URL: a card or an .ics
// can be several KB, and is nobody's business in a browser's history. It is held in memory and
// read once, so a reload, or going back and forward, opens an empty Editor of the same type.
import type { useRouter } from 'expo-router';

import { editorParams, importTarget, type ImportTarget } from '@/core';

let pending: { id: string; target: ImportTarget } | null = null;

/** Holds an import for the Editor and returns its route. A second import replaces the first. */
export function pendingImportRoute(target: ImportTarget) {
  // Unique across reloads too: an old URL must never pick up a newer import.
  const importId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  pending = { id: importId, target };
  return {
    pathname: '/editor' as const,
    params: editorParams({ kind: 'type', type: target.type, importId }),
  };
}

/** The import a route was opened for, the first time it asks; null after that. */
export function takePendingImport(id: string | undefined): ImportTarget | null {
  if (!pending || pending.id !== id) return null;
  const { target } = pending;
  pending = null;
  return target;
}

/**
 * Opens text from outside the app as a new code in the Editor. A route that only receives the
 * text (a share target) passes `replace`, so Cancel goes back to what was open before it.
 */
export function openImport(
  router: Pick<ReturnType<typeof useRouter>, 'push' | 'replace'>,
  text: string,
  { mimeType, replace = false }: { mimeType?: string; replace?: boolean } = {}
): void {
  router[replace ? 'replace' : 'push'](pendingImportRoute(importTarget(text, mimeType)));
}
