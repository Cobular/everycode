// Where Settings live on web: localStorage, which is synchronous and needs no worker.
const KEY = 'everycode.settings';

export function loadStoredSettings(): string | null {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

export function saveStoredSettings(value: string): void {
  try {
    globalThis.localStorage?.setItem(KEY, value);
  } catch {
    // Private browsing or storage turned off: settings last for this visit only.
  }
}
