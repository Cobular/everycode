// What Settings does besides flipping switches: export, import and delete the library, and the
// version line. Shared by the native and web screens.
import Constants from 'expo-constants';
import { useState } from 'react';

import { BackupError } from '@/core';
import { exportLibraryFile, importLibraryFile, importSummary } from '@/data/backupActions';
import { notifyLibraryChanged, useCodeStore } from '@/data/StoreProvider';
import { confirm, notify } from '@/ui/dialogs';

export const SOURCE_CODE_URL = 'https://github.com/crypt-o-graphic/everycode';
export const PRIVACY_POLICY_URL = 'https://everycode.cobular.com/privacy';

export function useSettingsActions() {
  const store = useCodeStore();
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (e) {
      notify(
        e instanceof BackupError ? 'Not an Everycode backup' : 'Something went wrong',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setBusy(false);
    }
  };

  const exportLibrary = () =>
    run(async () => {
      if (!store) return;
      await exportLibraryFile(store);
    });

  const importLibrary = () =>
    run(async () => {
      if (!store) return;
      const r = await importLibraryFile(store);
      if (!r) return;
      notifyLibraryChanged();
      notify('Imported', importSummary(r));
    });

  const deleteAll = () =>
    run(async () => {
      if (!store) return;
      const ok = await confirm({
        title: 'Delete all codes?',
        message: 'This cannot be undone.',
        confirmLabel: 'Delete all',
        destructive: true,
      });
      if (!ok) return;
      await store.deleteAll();
      notifyLibraryChanged();
    });

  const commit = Constants.expoConfig?.extra?.commit as string | undefined;
  const version = [Constants.expoConfig?.version, commit && `(${commit})`]
    .filter(Boolean)
    .join(' ');

  return { ready: !!store && !busy, exportLibrary, importLibrary, deleteAll, version };
}
