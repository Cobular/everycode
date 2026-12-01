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

import { openExpoDriver } from './expo-driver';
import { CodeStore } from './store';

export type StoreState =
  | { status: 'opening'; store: null; error: null }
  | { status: 'ready'; store: CodeStore; error: null }
  | { status: 'failed'; store: null; error: string };

const OPENING: StoreState = { status: 'opening', store: null, error: null };

const StoreContext = createContext<StoreState>(OPENING);

let opened: Promise<CodeStore> | null = null;

/** Opens the library once per app run; later calls share the same store. */
export function openLibraryStore(): Promise<CodeStore> {
  opened ??= openExpoDriver().then((driver) => CodeStore.open(driver));
  opened.catch(() => {
    opened = null;
  });
  return opened;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(OPENING);
  useEffect(() => {
    let cancelled = false;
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
    };
  }, []);
  return <StoreContext value={state}>{children}</StoreContext>;
}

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
