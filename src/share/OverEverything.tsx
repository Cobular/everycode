import type { ReactNode } from 'react';

/** The root's last child is over every screen. iOS presents modals above the root: .ios.tsx. */
export function OverEverything({ children }: { children: ReactNode }) {
  return children;
}
