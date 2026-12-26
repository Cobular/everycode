export interface DateDialogProps {
  /** The date the dialogs start on. */
  date: Date;
  /** Asks for the time of day after the day. */
  withTime: boolean;
  onPick(date: Date): void;
  onDismiss(): void;
}
