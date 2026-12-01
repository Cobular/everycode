// Web shows the result as a card on the page (ScanScreen draws it inline), so there is no sheet.
import type { ReactNode } from 'react';

export function ResultSheet(_props: {
  open: boolean;
  onDismiss(): void;
  onHeight?(height: number): void;
  children: ReactNode;
}) {
  return null;
}
