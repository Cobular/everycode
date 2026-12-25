import type { ReactNode } from 'react';

export interface SettingsListProps {
  children: ReactNode;
}

export interface ValueRowProps {
  label: string;
  value?: string;
  onPress?: () => void;
  /** iOS: false for a row that leaves the app, which gets no chevron. */
  chevron?: boolean;
}

export interface ActionRowProps {
  label: string;
  /** Left out while the action is not available. */
  onPress?: () => void;
  destructive?: boolean;
}

export interface MenuRowProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}
