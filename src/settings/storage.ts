// Where Settings live on iOS and Android: expo-sqlite's key-value store, read synchronously at
// launch so the theme is right on the first frame. Web: storage.web.ts.
import { Storage } from 'expo-sqlite/kv-store';

const KEY = 'everycode.settings';

export function loadStoredSettings(): string | null {
  try {
    return Storage.getItemSync(KEY);
  } catch {
    return null;
  }
}

export function saveStoredSettings(value: string): void {
  Storage.setItemAsync(KEY, value).catch(() => {
    // A failed write keeps the in-memory value; the next change tries again.
  });
}
