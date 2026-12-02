// Library (DESIGN.md, "Library"): large title, gear (Settings), Select, and a menu for sort
// and export; a search field and filter chips; rows grouped by Today, Yesterday, This week,
// then month.
import { useRouter } from 'expo-router';
import { type ComponentRef, type RefObject, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BackupError,
  type Code,
  type CodeGroup,
  LIBRARY_FILTERS,
  type LibraryFilterId,
  type LibrarySort,
} from '@/core';
import { exportLibraryFile, importLibraryFile, importSummary } from '@/data/backupActions';
import { notifyLibraryChanged, useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { useOpenSettings } from '@/settings/navigation';
import { confirm, notify } from '@/ui/dialogs';
import { hapticSelection, hapticWarning } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { MenuButton, type MenuItem } from '@/ui/Menu';
import { TopBarButton } from '@/ui/TopBarButton';
import { spacing, typography, useTheme } from '@/ui/theme';

import { EmptyLibrary } from './EmptyLibrary';
import { LibraryRow } from './LibraryRow';

/** The library's search field, which the wide layout focuses on ⌘F. */
export type SearchInput = ComponentRef<typeof TextInput>;

/**
 * The wide layout's list pane (DESIGN.md, "Layout and navigation"): the sidebar holds the
 * filters and Settings, and the shell holds the search and which code is open.
 */
export interface LibraryPane {
  filter: LibraryFilterId;
  search: string;
  onSearch(query: string): void;
  /** The code open in the detail pane, highlighted in the list. */
  activeId: string | null;
  onOpen(code: Code): void;
  onScan(): void;
  onCreate(): void;
  /** Every code in the list, in display order, after each load (for the arrow keys). */
  onCodes(codes: readonly Code[]): void;
  searchRef: RefObject<SearchInput | null>;
}

// On web the tabs float at the top of the window (expo-router native tabs), above the content.
const WEB_TAB_BAR = Platform.OS === 'web' ? 64 : 0;

/** The wide layout's list, so keyboard handling can tell a list row from other buttons. */
export const LIBRARY_LIST_ID = 'library-list';

const SORTS: readonly { value: LibrarySort; label: string }[] = [
  { value: 'recent', label: 'Most recent' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name' },
  { value: 'most-scanned', label: 'Most scanned' },
];

interface Loaded {
  groups: CodeGroup<Code>[];
  total: number;
  now: Date;
}

export function LibraryScreen({ pane }: { pane?: LibraryPane } = {}) {
  const router = useRouter();
  const openSettings = useOpenSettings();
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  const store = useCodeStore();
  const revision = useLibraryRevision();

  const [ownSearch, setSearch] = useState('');
  const search = pane?.search ?? ownSearch;
  const [ownFilter, setFilter] = useState<LibraryFilterId>('all');
  const filter = pane?.filter ?? ownFilter;
  const [sort, setSort] = useState<LibrarySort>('recent');
  const [data, setData] = useState<Loaded | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const listRef = useRef<SectionList<Code, { title: string; data: Code[] }>>(null);

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    const now = new Date();
    void Promise.all([store.listCodes({ search, filter, sort, now }), store.counts()]).then(
      ([list, counts]) => {
        if (!cancelled) setData({ groups: list.groups, total: counts.all, now });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [store, revision, search, filter, sort]);

  const onCodes = pane?.onCodes;
  useEffect(() => {
    if (data) onCodes?.(data.groups.flatMap((g) => g.items));
  }, [data, onCodes]);

  // Keeps the open code in view as the arrow keys move through the list.
  const activeId = pane?.activeId ?? null;
  useEffect(() => {
    if (!activeId || !data) return;
    const sectionIndex = data.groups.findIndex((g) => g.items.some((c) => c.id === activeId));
    if (sectionIndex < 0) return;
    const itemIndex = data.groups[sectionIndex]!.items.findIndex((c) => c.id === activeId);
    listRef.current?.scrollToLocation({
      sectionIndex,
      itemIndex,
      viewPosition: 0.5,
      animated: false,
    });
  }, [activeId, data]);

  const run = async (task: () => Promise<void>) => {
    try {
      await task();
    } catch (e) {
      notify(
        e instanceof BackupError ? 'Not an Everycode backup' : 'Something went wrong',
        e instanceof Error ? e.message : String(e)
      );
    }
  };

  // Row actions -------------------------------------------------------------------------------

  const open = (code: Code) =>
    pane ? pane.onOpen(code) : router.push({ pathname: '/code/[id]', params: { id: code.id } });
  const show = (code: Code) => {
    hapticSelection();
    router.push({ pathname: '/show/[id]', params: { id: code.id } });
  };
  const star = (code: Code) =>
    run(async () => {
      if (!store) return;
      hapticSelection();
      await store.setStarred(code.id, !code.starred);
      notifyLibraryChanged();
    });
  const remove = (code: Code) =>
    run(async () => {
      if (!store) return;
      hapticWarning();
      await store.deleteCode(code.id);
      notifyLibraryChanged();
    });
  const toggleSelect = (code: Code) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code.id)) next.delete(code.id);
      else next.add(code.id);
      return next;
    });

  // Selection actions -------------------------------------------------------------------------

  const endSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const visibleCodes = data?.groups.flatMap((g) => g.items) ?? [];
  const chosen = visibleCodes.filter((c) => selected.has(c.id));

  const starSelected = () =>
    run(async () => {
      if (!store || chosen.length === 0) return;
      hapticSelection();
      const on = chosen.some((c) => !c.starred);
      for (const c of chosen) await store.setStarred(c.id, on);
      notifyLibraryChanged();
      endSelecting();
    });
  const exportSelected = () =>
    run(async () => {
      if (!store || chosen.length === 0) return;
      await exportLibraryFile(
        store,
        chosen.map((c) => c.id)
      );
      endSelecting();
    });
  const deleteSelected = () =>
    run(async () => {
      if (!store || chosen.length === 0) return;
      const n = chosen.length;
      const ok = await confirm({
        title: n === 1 ? 'Delete 1 code?' : `Delete ${n} codes?`,
        message: 'This cannot be undone.',
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!ok) return;
      hapticWarning();
      for (const c of chosen) await store.deleteCode(c.id);
      notifyLibraryChanged();
      endSelecting();
    });

  const importBackup = () =>
    run(async () => {
      if (!store) return;
      const r = await importLibraryFile(store);
      if (!r) return;
      notifyLibraryChanged();
      notify('Imported', importSummary(r));
    });

  const menuItems: MenuItem[] = [
    ...SORTS.map((s) => ({
      label: s.label,
      checked: sort === s.value,
      onPress: () => setSort(s.value),
    })),
    {
      label: 'Export library…',
      separated: true,
      onPress: () =>
        void run(async () => {
          if (store) await exportLibraryFile(store);
        }),
    },
  ];

  // Layout ------------------------------------------------------------------------------------

  const empty = data !== null && data.total === 0;

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + (pane ? 8 : WEB_TAB_BAR) }]}>
      {selecting ? (
        <>
          <TopBarButton
            onPress={() => void starSelected()}
            accessibilityLabel="Star selected"
            style={chosen.length === 0 && styles.disabled}
          >
            <Icon name="star" size={19} color={colors.accentText} />
          </TopBarButton>
          <TopBarButton
            onPress={() => void exportSelected()}
            accessibilityLabel="Export selected"
            style={chosen.length === 0 && styles.disabled}
          >
            <Icon name="share" size={19} color={colors.accentText} />
          </TopBarButton>
          <TopBarButton
            onPress={() => void deleteSelected()}
            accessibilityLabel="Delete selected"
            style={chosen.length === 0 && styles.disabled}
          >
            <Icon name="trash" size={19} color={colors.destructive} />
          </TopBarButton>
          <View style={styles.spacer} />
          <TopBarButton label="Done" onPress={endSelecting} />
        </>
      ) : (
        <>
          {pane ? (
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[styles.paneTitle, { color: colors.text }]}
            >
              Library
            </Text>
          ) : (
            <TopBarButton onPress={openSettings} accessibilityLabel="Settings">
              <Icon name="gear" size={20} color={colors.text} />
            </TopBarButton>
          )}
          <View style={styles.spacer} />
          {!empty && (
            <>
              <TopBarButton label="Select" onPress={() => setSelecting(true)} />
              <MenuButton items={menuItems}>
                {(openMenu) => (
                  <TopBarButton onPress={openMenu} accessibilityLabel="Sort and export">
                    <Icon name="ellipsis" size={20} color={colors.text} />
                  </TopBarButton>
                )}
              </MenuButton>
            </>
          )}
        </>
      )}
    </View>
  );

  const title = pane ? (
    selecting && chosen.length > 0 ? (
      <Text style={[typography.secondary, styles.paneSelected, { color: colors.secondaryText }]}>
        {`${chosen.length} selected`}
      </Text>
    ) : null
  ) : (
    <Text
      accessibilityRole="header"
      style={[typography.largeTitle, styles.title, { color: colors.text }]}
    >
      {selecting && chosen.length > 0 ? `${chosen.length} selected` : 'Library'}
    </Text>
  );

  if (empty) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {topBar}
        {title}
        <EmptyLibrary
          onScan={pane ? pane.onScan : () => router.navigate('/')}
          onCreate={pane ? pane.onCreate : () => router.navigate('/create')}
          onImport={() => void importBackup()}
        />
      </View>
    );
  }

  const header = (
    <View>
      {title}
      <View style={[styles.search, { backgroundColor: colors.searchField }]}>
        <Icon name="search" size={18} color={colors.secondaryText} weight={2} />
        <TextInput
          ref={pane?.searchRef}
          value={search}
          onChangeText={pane?.onSearch ?? setSearch}
          placeholder="Search text, names, notes"
          placeholderTextColor={colors.secondaryText}
          accessibilityLabel="Search library"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={[styles.searchInput, { color: colors.text }]}
        />
      </View>
      {!pane && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityRole="tablist"
        >
          {LIBRARY_FILTERS.map((f) => {
            const on = f.id === filter;
            return (
              <Pressable
                key={f.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f.id)}
                style={[
                  styles.chip,
                  on
                    ? { backgroundColor: colors.accent, borderColor: colors.accent }
                    : {
                        backgroundColor: colors.card,
                        borderColor: scheme === 'dark' ? colors.separator : '#D1D1D6',
                      },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: on ? colors.onAccent : colors.text, fontWeight: on ? '600' : '500' },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  const sections = (data?.groups ?? []).map((g) => ({ title: g.title, data: g.items }));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {topBar}
      <SectionList
        ref={listRef}
        nativeID={pane ? LIBRARY_LIST_ID : undefined}
        sections={sections}
        onScrollToIndexFailed={() => {}}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + (pane ? 24 : 120) }}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <Text
              accessibilityRole="header"
              style={[
                typography.sectionHeader,
                styles.sectionHeader,
                { color: colors.secondaryText },
              ]}
            >
              {section.title}
            </Text>
          ) : (
            <View style={styles.untitled} />
          )
        }
        renderItem={({ item, index, section }) => (
          <LibraryRow
            code={item}
            now={data?.now ?? new Date()}
            first={index === 0}
            last={index === section.data.length - 1}
            selecting={selecting}
            selected={selected.has(item.id)}
            active={!selecting && item.id === activeId}
            onOpen={open}
            onShow={show}
            onToggleSelect={toggleSelect}
            onStar={(c) => void star(c)}
            onDelete={(c) => void remove(c)}
          />
        )}
        ListEmptyComponent={
          data ? (
            <Text style={[typography.body, styles.noMatches, { color: colors.secondaryText }]}>
              No matches
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.screenMargin,
    minHeight: 44,
  },
  spacer: { flex: 1 },
  disabled: { opacity: 0.4 },
  title: { marginTop: 2, paddingHorizontal: 20, letterSpacing: 0.2 },
  paneTitle: { fontSize: 26, fontWeight: '700', flexShrink: 1, paddingLeft: 4 },
  paneSelected: { paddingHorizontal: 20, paddingTop: 2 },
  search: {
    marginTop: 10,
    marginHorizontal: spacing.screenMargin,
    height: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    paddingVertical: 0,
    outlineColor: 'transparent',
    outlineWidth: 0,
  },
  chips: { gap: 8, paddingHorizontal: spacing.screenMargin, paddingTop: 12, paddingBottom: 4 },
  chip: {
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: { fontSize: 14 },
  sectionHeader: {
    paddingHorizontal: spacing.sectionHeaderInset,
    paddingTop: 18,
    paddingBottom: 7,
  },
  untitled: { height: 18 },
  noMatches: { textAlign: 'center', marginTop: 40 },
});
