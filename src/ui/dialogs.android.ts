// Dialogs on Android: Material 3's, drawn by DialogHost at the root of the app. React Native's
// Alert is the older AppCompat dialog (square corners, capitals, its own colours).
import type { ConfirmOptions } from './dialogs';

export type { ConfirmOptions } from './dialogs';

export interface OpenDialog {
  id: number;
  title: string;
  message?: string;
  confirmLabel: string;
  /** Without it the dialog has one button (notify). */
  cancelLabel?: string;
  destructive?: boolean;
  resolve(confirmed: boolean): void;
}

let queue: readonly OpenDialog[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function set(next: readonly OpenDialog[]) {
  queue = next;
  listeners.forEach((l) => l());
}

function show(dialog: Omit<OpenDialog, 'id' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => set([...queue, { ...dialog, id: nextId++, resolve }]));
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The dialog on screen. Others wait until it is answered. */
export function currentDialog(): OpenDialog | null {
  return queue[0] ?? null;
}

/** Closes a dialog with its answer. A second answer to the same dialog does nothing. */
export function answer(id: number, confirmed: boolean): void {
  const dialog = queue.find((d) => d.id === id);
  if (!dialog) return;
  set(queue.filter((d) => d !== dialog));
  dialog.resolve(confirmed);
}

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return show({ ...options, cancelLabel: 'Cancel' });
}

export function notify(title: string, message?: string): void {
  void show({ title, message, confirmLabel: 'OK' });
}
