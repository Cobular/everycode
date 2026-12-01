// The browser's own dialogs, since react-native-web's Alert does nothing.
import type { ConfirmOptions } from './dialogs';

export type { ConfirmOptions } from './dialogs';

export function confirm({ title, message }: ConfirmOptions): Promise<boolean> {
  return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
}

export function notify(title: string, message?: string): void {
  window.alert(message ? `${title}\n\n${message}` : title);
}
