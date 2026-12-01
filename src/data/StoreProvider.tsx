// The app's one CodeStore, opened at launch and shared through a context, plus a revision
// counter screens can watch to reload after any write.
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';

import { StyleSheet, Text, View } from 'react-native';

import { typography, useTheme } from '@/ui/theme';

import { acquireDatabaseLock } from './dbLock';
import { openExpoDriver } from './expo-driver';
import { retryWhileLocked } from './retry';
import { CodeStore } from './store';

export type StoreState =
  | { status: 'opening'; store: null; error: null }
  /** Web only: another tab has the library open; this one opens it once that tab closes. */
  | { status: 'waiting'; store: null; error: null }
  | { status: 'ready'; store: CodeStore; error: null }
  | { status: 'failed'; store: null; error: string };

const OPENING: StoreState = { status: 'opening', store: null, error: null };
const WAITING: StoreState = { status: 'waiting', store: null, error: null };

const StoreContext = createContext<StoreState>(OPENING);

let opened: Promise<CodeStore> | null = null;

const waitingListeners = new Set<() => void>();

/** Opens the library once per app run; later calls share the same store. */
export function openLibraryStore(): Promise<CodeStore> {
  opened ??= acquireDatabaseLock(() => waitingListeners.forEach((l) => l()))
    .then(() => retryWhileLocked(openExpoDriver))
    .then((driver) => CodeStore.open(driver));
  opened.catch(() => {
    opened = null;
  });
  return opened;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(OPENING);
  useEffect(() => {
    let cancelled = false;
    const onWaiting = () => !cancelled && setState(WAITING);
    waitingListeners.add(onWaiting);
    openLibraryStore().then(
      (store) => !cancelled && setState({ status: 'ready', store, error: null }),
      (e: unknown) =>
        !cancelled &&
        setState({
          status: 'failed',
          store: null,
          error: e instanceof Error ? e.message : String(e),
        })
    );
    return () => {
      cancelled = true;
      waitingListeners.delete(onWaiting);
    };
  }, []);
  return (
    <StoreContext value={state}>
      {children}
      {state.status === 'waiting' && <OpenElsewhere />}
    </StoreContext>
  );
}

function OpenElsewhere() {
  const { colors } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: colors.background }]}>
      <Text style={[typography.body, { color: colors.secondaryText }]}>
        Everycode is open in another tab.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', padding: 32 },
});

/** The store's state: `store` is null until it has opened (or if it failed to). */
export function useStoreState(): StoreState {
  return use(StoreContext);
}

/** The library store, or null while it opens. */
export function useCodeStore(): CodeStore | null {
  return use(StoreContext).store;
}

// Change notifications ------------------------------------------------------------------------

let revision = 0;
const listeners = new Set<() => void>();

/** Call after writing to the store so screens showing the library reload. */
export function notifyLibraryChanged(): void {
  revision += 1;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A number that changes after every library write; use it as an effect dependency. */
export function useLibraryRevision(): number {
  return useSyncExternalStore(
    subscribe,
    () => revision,
    () => revision
  );
}
