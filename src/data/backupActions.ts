// Export and import flows shared by Settings and Library: a backup file out through the
// share sheet (a download on web), and back in through the file picker.
import { backupFileName, serializeBackup } from '../core';

import { pickBackupText, shareBackupFile } from './backupFiles';
import type { CodeStore, ImportResult } from './store';

/** Shares the whole library, or only the codes in `ids`, as a backup file. */
export async function exportLibraryFile(store: CodeStore, ids?: readonly string[]): Promise<void> {
  const now = new Date();
  await shareBackupFile(backupFileName(now), serializeBackup(await store.exportBackup(now, ids)));
}

/** Asks for a backup file and merges it into the library; null if the user cancelled. */
export async function importLibraryFile(store: CodeStore): Promise<ImportResult | null> {
  const text = await pickBackupText();
  if (text === null) return null;
  return store.importBackup(text, 'merge');
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "3 new codes, 0 updated codes, 5 scans." */
export function importSummary(r: ImportResult): string {
  return `${plural(r.codesAdded, 'new code')}, ${plural(r.codesUpdated, 'updated code')}, ${plural(r.scansAdded, 'scan')}.`;
}
