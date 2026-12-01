// The app's Settings: loaded once at launch, kept in a context, saved on every change.
import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import { Appearance, Platform } from 'react-native';

import {
  applySettings,
  DEFAULT_SETTINGS,
  parseSettings,
  serializeSettings,
  type Settings,
} from './model';
import { loadStoredSettings, saveStoredSettings } from './storage';

export interface SettingsContextValue {
  settings: Settings;
  /** Merges `patch` into the settings (validated) and saves them. */
  update(patch: Partial<Settings>): void;
  /** Replaces the settings with the result of `fn` (for the format toggles). */
  set(fn: (current: Settings) => Settings): void;
}

const noop = () => {};

const SettingsContext = createContext<SettingsContextValue>({
  settings: { ...DEFAULT_SETTINGS },
  update: noop,
  set: noop,
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => parseSettings(loadStoredSettings()));

  // Native views (tab bar, sheets, alerts, the status bar) follow the theme override too.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(settings.theme === 'system' ? 'unspecified' : settings.theme);
  }, [settings.theme]);

  const commit = (next: Settings) => {
    saveStoredSettings(serializeSettings(next));
    return next;
  };

  const value: SettingsContextValue = {
    settings,
    update: (patch) => setSettings((current) => commit(applySettings(current, patch))),
    set: (fn) => setSettings((current) => commit(applySettings(current, fn(current)))),
  };

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

/** The settings and a way to change them. Works without a provider (defaults, read-only). */
export function useSettings(): SettingsContextValue {
  return use(SettingsContext);
}

/** One setting's value. */
export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return use(SettingsContext).settings[key];
}
