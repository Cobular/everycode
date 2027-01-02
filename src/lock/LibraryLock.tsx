// Settings → Privacy → "Lock library". While the setting is on, library content
// (the Library tab, and later Detail) stays hidden until the user authenticates; it locks
// again whenever the app goes to the background.
import * as LocalAuthentication from 'expo-local-authentication';
import { useIsFocused } from 'expo-router';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { currentIncoming, subscribe } from '@/share/arrivals';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { font, useTheme } from '@/ui/theme';
import { useSideInsets } from '@/ui/useSideInsets';

export interface LibraryLockValue {
  /** The setting is on. */
  enabled: boolean;
  /** Library content must be hidden right now. */
  locked: boolean;
  /** The device can authenticate (biometrics or passcode); null while checking. */
  available: boolean | null;
  /** Asks for Face ID (or the passcode); true when unlocked. */
  unlock(): Promise<boolean>;
  lock(): void;
  /** Turns the setting on (after a successful authentication) or off. */
  setEnabled(enabled: boolean): Promise<boolean>;
}

const LibraryLockContext = createContext<LibraryLockValue | null>(null);

async function canAuthenticate(): Promise<boolean> {
  try {
    if (!(await LocalAuthentication.hasHardwareAsync())) return false;
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

async function authenticate(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Library',
      cancelLabel: 'Cancel',
    });
    return result.success;
  } catch {
    return false;
  }
}

export function LibraryLockProvider({ children }: { children: ReactNode }) {
  const { settings, update } = useSettings();
  const enabled = settings.lockLibrary;
  const [available, setAvailable] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const busy = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void canAuthenticate().then((ok) => !cancelled && setAvailable(ok));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setUnlocked(false);
    });
    return () => sub.remove();
  }, []);

  const unlock = useCallback(() => {
    busy.current ??= authenticate().then((ok) => {
      busy.current = null;
      if (ok) setUnlocked(true);
      return ok;
    });
    return busy.current;
  }, []);

  const setEnabled = useCallback(
    async (on: boolean) => {
      if (!on) {
        update({ lockLibrary: false });
        return true;
      }
      if (!(await canAuthenticate()) || !(await authenticate())) return false;
      setUnlocked(true);
      update({ lockLibrary: true });
      return true;
    },
    [update]
  );

  const value: LibraryLockValue = {
    enabled,
    // A device that cannot authenticate any more cannot lock the user out of their library.
    locked: enabled && !unlocked && available !== false,
    available,
    unlock,
    lock: () => setUnlocked(false),
    setEnabled,
  };
  return <LibraryLockContext value={value}>{children}</LibraryLockContext>;
}

export function useLibraryLock(): LibraryLockValue {
  const value = use(LibraryLockContext);
  if (!value) throw new Error('useLibraryLock needs a LibraryLockProvider');
  return value;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** Long enough for the Editor to open over the library with what was shared into the app. */
const ASK_MS = 100;

/**
 * Shows `children` only while the library is unlocked; asks to unlock when it appears. Not from
 * behind another screen: the tabs are there under Scan, and under what was shared into the app.
 */
export function LibraryLock({ children }: { children: ReactNode }) {
  const { locked, unlock, available } = useLibraryLock();
  const { colors } = useTheme();
  const sides = useSideInsets();
  const asked = useRef(false);
  const focused = useIsFocused();
  const active = useAppActive();
  const sharing = useSyncExternalStore(subscribe, currentIncoming, () => null) !== null;
  const inFront = focused && active && !sharing;

  useEffect(() => {
    if (!locked) {
      asked.current = false;
      return;
    }
    if (asked.current || available === null || !inFront) return;
    const timer = setTimeout(() => {
      asked.current = true;
      void unlock();
    }, ASK_MS);
    return () => clearTimeout(timer);
  }, [locked, available, inFront, unlock]);

  if (!locked) return children;
  return (
    <View style={[styles.screen, sides, { backgroundColor: colors.background }]}>
      <Icon name="lock" size={44} color={colors.secondaryText} />
      <Text accessibilityRole="header" style={[font('headline'), { color: colors.text }]}>
        Library locked
      </Text>
      <Button label="Unlock" variant="filled" onPress={() => void unlock()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
