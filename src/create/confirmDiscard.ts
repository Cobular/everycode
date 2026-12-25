// Asks before the Editor closes on unsaved changes. iOS uses an action sheet
// (confirmDiscard.ios.ts); Android and web use a dialog.
import { confirm } from '@/ui/dialogs';

export function confirmDiscard(): Promise<boolean> {
  return confirm({ title: 'Discard changes?', confirmLabel: 'Discard', destructive: true });
}
