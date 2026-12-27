// Only iOS raises the result in a native sheet (ResultSheet.ios.tsx). Android docks a card above
// the navigation bar instead (DockedCard.tsx), and web draws the card in the page.
import type { ReactNode } from 'react';

export function ResultSheet(_props: {
  open: boolean;
  onDismiss(): void;
  onHeight?(height: number): void;
  solid?: boolean;
  children: ReactNode;
}) {
  return null;
}
