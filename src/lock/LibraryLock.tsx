// Settings → Privacy → "Lock library with Face ID". While the setting is on, library content
// (the Library tab, and later Detail) stays hidden until the user authenticates; it locks
// again whenever the app goes to the background.
import * as LocalAuthentication from 'expo-local-authentication';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { Icon } from '@/ui/Icon';
import { radii, typography, useTheme } from '@/ui/theme';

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

/** Shows `children` only while the library is unlocked; asks to unlock when it appears. */
export function LibraryLock({ children }: { children: ReactNode }) {
  const { locked, unlock, available } = useLibraryLock();
  const { colors } = useTheme();
  const asked = useRef(false);

  useEffect(() => {
    if (!locked) {
      asked.current = false;
      return;
    }
    if (asked.current || available === null) return;
    asked.current = true;
    void unlock();
  }, [locked, available, unlock]);

  if (!locked) return children;
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Icon name="lock" size={44} color={colors.secondaryText} />
      <Text accessibilityRole="header" style={[typography.rowTitle, { color: colors.text }]}>
        Library locked
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void unlock()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>Unlock</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  button: {
    height: 46,
    paddingHorizontal: 28,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
