// The wide layout (DESIGN.md, "Layout and navigation" and "Wide layout extras"): the sidebar,
// the library list, and the detail of the selected code. Scan puts the camera and its results in
// place of the last two; Create takes the whole main area. On web an image dropped or pasted anywhere is
// scanned, ⌘F searches, the arrow keys move through the list and Enter opens Show code.
//
// The section lives in the URL (`/`, `/library`, `/create`, the same routes as the phone's
// tabs), so a window that narrows lands on the matching tab. Selection, filter and search are
// state here: a code's own URL (`/code/[id]`) is the phone's full-screen Detail.
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CreateRoute from '@/app/(tabs)/create/index';
import type { Code, LibraryFilterId } from '@/core';
import type { FilterCounts } from '@/data/store';
import { notifyLibraryChanged, useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { DetailScreen } from '@/detail/DetailScreen';
import { LibraryScreen, type SearchInput } from '@/library/LibraryScreen';
import { LibraryLock } from '@/lock/LibraryLock';
import type { DecodedImage } from '@/scan';
import { ScanScreen } from '@/scan/ScanScreen';
import { useImagePasteAndDrop } from '@/scan/useImagePasteAndDrop';
import { acceptsResult, readerFormats } from '@/settings/model';
import { useOpenSettings } from '@/settings/navigation';
import { useSettings } from '@/settings/SettingsProvider';
import { hapticSelection } from '@/ui/haptics';
import { NoticeView, useNotice } from '@/ui/Notice';
import { accent, useTheme, withAlpha } from '@/ui/theme';

import {
  filterListing,
  isSectionPath,
  neighbourAfterRemoval,
  searchListing,
  SECTION_PATHS,
  sectionForPath,
  stepSelection,
  type WideCommand,
  type WideSection,
} from './model';
import { takeSavedCode } from './savedCode';
import { Sidebar } from './Sidebar';
import { useWideKeys } from './useWideKeys';

export const LIST_WIDTH = 340;

export function WideShell({ initialPath }: { initialPath: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  const { settings } = useSettings();
  const store = useCodeStore();
  const revision = useLibraryRevision();
  const openSettings = useOpenSettings();
  const { notice, show: showNotice } = useNotice(2200);

  // Swapping the phone's tabs for the shell drops the tab from the URL (it falls back to `/`
  // just after the shell mounts), so the tab the window was on is kept until the user picks a
  // section.
  const [restoring, setRestoring] = useState<WideSection | null>(() => sectionForPath(initialPath));
  const section = restoring ?? sectionForPath(pathname);
  const [filter, setFilter] = useState<LibraryFilterId>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [counts, setCounts] = useState<FilterCounts | null>(null);
  const [listed, setListed] = useState<readonly Code[]>([]);
  const searchRef = useRef<SearchInput>(null);
  const focusSearch = useRef(false);

  // Paste, drop and keys only while nothing (Settings, Show code) is over the shell.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    void store.counts().then((c) => !cancelled && setCounts(c));
    return () => {
      cancelled = true;
    };
  }, [store, revision]);

  const goTo = useCallback(
    (next: WideSection) => {
      setRestoring(null);
      // Scan and Create unmount the list, which previously owned and reset its search.
      if (next !== 'library') setSearch('');
      if (sectionForPath(pathname) !== next) router.navigate(SECTION_PATHS[next]);
    },
    [router, pathname]
  );

  // Only while the URL is a tab route: the Editor, Settings and Show code open over the shell.
  useEffect(() => {
    if (restoring && isSectionPath(pathname) && restoring !== sectionForPath(pathname)) {
      router.navigate(SECTION_PATHS[restoring]);
    }
  }, [router, pathname, restoring]);

  const select = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      goTo('library');
    },
    [goTo]
  );

  // A code saved in the Editor opens here, selected in the list, once the Editor has closed.
  useFocusEffect(
    useCallback(() => {
      const code = takeSavedCode();
      if (!code) return;
      setFilter((current) => filterListing(code, current));
      setSearch((current) => searchListing(code, current));
      select(code.id);
    }, [select])
  );

  // The library always shows a code when it has one: the first until one is picked.
  const shownId = section === 'library' ? (selectedId ?? listed[0]?.id ?? null) : null;

  const onDeleted = useCallback(() => {
    if (!shownId) return;
    setSelectedId(
      neighbourAfterRemoval(
        listed.map((c) => c.id),
        shownId
      )
    );
  }, [shownId, listed]);

  // ⌘F from Scan or Create brings the list back first, then focuses its search field.
  useEffect(() => {
    if (section === 'library' && focusSearch.current) {
      focusSearch.current = false;
      searchRef.current?.focus();
    }
  });

  const onCommand = (command: WideCommand) => {
    if (command === 'search') {
      if (section !== 'library') {
        focusSearch.current = true;
        goTo('library');
      } else {
        searchRef.current?.focus();
      }
      return;
    }
    if (section !== 'library') return;
    const ids = listed.map((c) => c.id);
    if (command === 'show') {
      if (shownId && ids.includes(shownId)) {
        hapticSelection();
        router.push({ pathname: '/show/[id]', params: { id: shownId } });
      }
      return;
    }
    const next = stepSelection(ids, shownId, command === 'next' ? 1 : -1);
    if (next) select(next);
  };
  useWideKeys(onCommand, searchRef, focused);

  // Every code in a pasted or dropped image is saved; the first one opens. On Scan, a lone image
  // is left to the pane, which opens it like a photo and outlines its codes.
  const formats = readerFormats(settings);
  const onImage = async (image: DecodedImage) => {
    const results = image.results.filter((r) => acceptsResult(settings, r));
    if (!store || results.length === 0) {
      showNotice('No code found');
      return;
    }
    const ids: string[] = [];
    try {
      for (const result of results) {
        const outcome = await store.insertScan(
          { result, source: 'paste' },
          { merge: settings.mergeRepeatScans }
        );
        ids.push(outcome.code.id);
      }
    } catch {
      showNotice('Not saved');
    }
    if (ids.length === 0) return;
    notifyLibraryChanged();
    hapticSelection();
    setFilter('all');
    select(ids[0]!);
  };
  const { dragging } = useImagePasteAndDrop({
    onDecoded: (image) => void onImage(image),
    onError: () => showNotice('No code found'),
    options: formats ? { formats } : undefined,
    accepts: (count) => section !== 'scan' || count > 1,
    enabled: focused,
  });

  const onFilter = (id: LibraryFilterId) => {
    setFilter(id);
    if (section !== 'library') goTo('library');
  };

  return (
    <View style={[styles.shell, { backgroundColor: colors.background }]}>
      <Sidebar
        section={section}
        filter={filter}
        counts={counts}
        topInset={insets.top}
        onSection={goTo}
        onFilter={onFilter}
        onSettings={openSettings}
      />

      {section === 'library' && (
        <View
          style={[
            styles.list,
            { borderRightColor: scheme === 'dark' ? colors.separator : '#D1D1D6' },
          ]}
        >
          <LibraryLock>
            <LibraryScreen
              pane={{
                filter,
                search,
                onSearch: setSearch,
                activeId: shownId,
                onOpen: (code) => select(code.id),
                onScan: () => goTo('scan'),
                onCreate: () => goTo('create'),
                onCodes: setListed,
                searchRef,
              }}
            />
          </LibraryLock>
        </View>
      )}

      <View style={styles.main}>
        {section === 'create' ? (
          <CreateRoute embedded={{ onOpenCode: select }} />
        ) : section === 'scan' ? (
          <ScanScreen embedded={{ onOpenCode: select }} />
        ) : shownId ? (
          <LibraryLock>
            <DetailScreen key={shownId} id={shownId} embedded={{ onDeleted }} />
          </LibraryLock>
        ) : null}
      </View>

      {dragging && <View pointerEvents="none" style={styles.dropTarget} />}
      <NoticeView notice={notice} bottom={insets.bottom + 24} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row' },
  list: { width: LIST_WIDTH, borderRightWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, minWidth: 0 },
  dropTarget: {
    ...StyleSheet.absoluteFill,
    borderWidth: 4,
    borderColor: accent,
    borderRadius: 24,
    margin: 8,
    backgroundColor: withAlpha(accent, 0.12),
  },
});
