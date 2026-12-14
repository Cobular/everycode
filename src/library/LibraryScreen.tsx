// Library (DESIGN.md, "Library"): the native large-title header with search, gear (Settings),
// Select, and a menu for filters, sort and export; rows grouped by Today, Yesterday, This week,
// then month. Web and the wide layout's list pane draw their own bar.
import { Stack, useRouter } from 'expo-router';
import { type ComponentRef, type RefObject, useEffect, useRef, useState } from 'react';
import {
  Platform,
  type ScrollViewProps,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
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
import { rememberCodes } from '@/data/codeMemory';
import { notifyLibraryChanged, useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { useOpenSettings } from '@/settings/navigation';
import { confirm, notify } from '@/ui/dialogs';
import { hapticSelection, hapticWarning } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import {
  KeyboardScrollView,
  type KeyboardScrollViewProps,
  renderKeyboardScrollView,
} from '@/ui/KeyboardScrollView';
import { MenuButton, type MenuItem } from '@/ui/Menu';
import { SectionTitle } from '@/ui/SectionTitle';
import { NATIVE_HEADER, useNativeSearchBarColors } from '@/ui/TabStack';
import { spacing, typography, useTheme } from '@/ui/theme';
import { useToolbarIcons } from '@/ui/toolbarIcon';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';
import { TopBarButton } from '@/ui/TopBarButton';
import { Txt } from '@/ui/Txt';

import { EmptyLibrary } from './EmptyLibrary';
import { LibraryRow } from './LibraryRow';

// The list's scroll view. Search results under the keyboard can still be scrolled up into view
// (KeyboardScrollView). The rows' swipe is a gesture-handler pan: on Android a plain ScrollView
// taking the touch no longer cancels it, so a scroll that drifts sideways opened a row (#46).
// Scrolling through gesture handler's ScrollView there lets the list and the swipe arbitrate:
// whichever starts wins.
const renderScrollComponent =
  Platform.OS === 'android'
    ? (props: ScrollViewProps) => (
        <KeyboardScrollView
          {...props}
          ScrollViewComponent={GestureScrollView as KeyboardScrollViewProps['ScrollViewComponent']}
        />
      )
    : renderKeyboardScrollView;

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
  const { colors } = useTheme();
  const searchBarColors = useNativeSearchBarColors();
  const icons = useToolbarIcons(
    {
      gear: 'gear',
      filter: 'filter',
      star: 'star',
      share: 'share',
      trash: 'trash',
    },
    colors.text
  );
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
        if (cancelled) return;
        // Detail opens a code from here in its first frame.
        rememberCodes(list.groups.flatMap((g) => g.items));
        setData({ groups: list.groups, total: counts.all, now });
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

  const exportAll = () =>
    void run(async () => {
      if (store) await exportLibraryFile(store);
    });

  // Web and the wide layout draw this menu themselves (Menu.tsx). The wide layout's sidebar
  // holds the filters, so its menu only sorts and exports.
  const menuItems: MenuItem[] = [
    ...(pane
      ? []
      : LIBRARY_FILTERS.map((f) => ({
          label: f.label,
          checked: filter === f.id,
          onPress: () => setFilter(f.id),
        }))),
    ...SORTS.map((s, i) => ({
      label: s.label,
      checked: sort === s.value,
      separated: !pane && i === 0,
      onPress: () => setSort(s.value),
    })),
    { label: 'Export library…', separated: true, onPress: exportAll },
  ];

  // Layout ------------------------------------------------------------------------------------

  const empty = data !== null && data.total === 0;
  const native = NATIVE_HEADER && !pane;
  const filtered = filter !== 'all';
  const titleText = selecting && chosen.length > 0 ? `${chosen.length} selected` : 'Library';

  // Phone, iOS and Android: the native header (DESIGN.md, "Library").
  const nativeHeader = native ? (
    <>
      <Stack.Screen options={{ title: titleText }} />
      {!empty && (
        <Stack.SearchBar
          {...searchBarColors}
          placeholder="Search text, names, notes"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(e) => setSearch(e.nativeEvent.text)}
        />
      )}
      {selecting ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={icons.star}
            accessibilityLabel="Star selected"
            disabled={chosen.length === 0}
            onPress={() => void starSelected()}
          />
          <Stack.Toolbar.Button
            icon={icons.share}
            accessibilityLabel="Export selected"
            disabled={chosen.length === 0}
            onPress={() => void exportSelected()}
          />
          <Stack.Toolbar.Button
            icon={icons.trash}
            accessibilityLabel="Delete selected"
            tintColor={colors.destructive}
            disabled={chosen.length === 0}
            onPress={() => void deleteSelected()}
          />
          <ToolbarTextButton variant="done" tintColor={colors.accent} onPress={endSelecting}>
            Done
          </ToolbarTextButton>
        </Stack.Toolbar>
      ) : (
        <>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              icon={icons.gear}
              accessibilityLabel="Settings"
              onPress={openSettings}
            />
          </Stack.Toolbar>
          {!empty && (
            <Stack.Toolbar placement="right">
              <ToolbarTextButton onPress={() => setSelecting(true)}>Select</ToolbarTextButton>
              <Stack.Toolbar.Menu
                icon={icons.filter}
                // A filter other than All tints the button.
                tintColor={filtered ? colors.accentText : undefined}
                accessibilityLabel="Filter, sort and export"
              >
                <Stack.Toolbar.Menu inline title="Show">
                  {LIBRARY_FILTERS.map((f) => (
                    <Stack.Toolbar.MenuAction
                      key={f.id}
                      isOn={filter === f.id}
                      onPress={() => setFilter(f.id)}
                    >
                      {f.label}
                    </Stack.Toolbar.MenuAction>
                  ))}
                </Stack.Toolbar.Menu>
                <Stack.Toolbar.Menu inline title="Sort by">
                  {SORTS.map((s) => (
                    <Stack.Toolbar.MenuAction
                      key={s.value}
                      isOn={sort === s.value}
                      onPress={() => setSort(s.value)}
                    >
                      {s.label}
                    </Stack.Toolbar.MenuAction>
                  ))}
                </Stack.Toolbar.Menu>
                <Stack.Toolbar.MenuAction icon={icons.share} onPress={exportAll}>
                  Export library…
                </Stack.Toolbar.MenuAction>
              </Stack.Toolbar.Menu>
            </Stack.Toolbar>
          )}
        </>
      )}
    </>
  ) : null;

  // Web and the wide layout's list pane: their own bar.
  const topBar = native ? null : (
    <View style={[styles.topBar, { paddingTop: insets.top + (pane ? 8 : 0) }]}>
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
            <Txt
              accessibilityRole="header"
              numberOfLines={1}
              variant="title2"
              emphasis="bold"
              style={styles.paneTitle}
            >
              Library
            </Txt>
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
                  <TopBarButton onPress={openMenu} accessibilityLabel="Filter, sort and export">
                    <Icon
                      name={filtered ? 'filter-fill' : 'filter'}
                      size={20}
                      color={filtered ? colors.accentText : colors.text}
                    />
                  </TopBarButton>
                )}
              </MenuButton>
            </>
          )}
        </>
      )}
    </View>
  );

  const title = native ? null : pane ? (
    selecting && chosen.length > 0 ? (
      <Txt variant="footnote" color={colors.secondaryText} style={styles.paneSelected}>
        {`${chosen.length} selected`}
      </Txt>
    ) : null
  ) : (
    <Text
      accessibilityRole="header"
      style={[typography.largeTitle, styles.title, { color: colors.text }]}
    >
      {titleText}
    </Text>
  );

  if (empty) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {nativeHeader}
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

  // Web and the wide layout: the search field sits under the title.
  const header = native ? undefined : (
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
          style={[typography.body, styles.searchInput, { color: colors.text }]}
        />
      </View>
    </View>
  );

  const sections = (data?.groups ?? []).map((g) => ({ title: g.title, data: g.items }));

  const list = (
    <SectionList
      ref={listRef}
      style={{ backgroundColor: colors.background }}
      nativeID={pane ? LIBRARY_LIST_ID : undefined}
      sections={sections}
      onScrollToIndexFailed={() => {}}
      keyExtractor={(c) => c.id}
      ListHeaderComponent={header}
      stickySectionHeadersEnabled={false}
      renderScrollComponent={renderScrollComponent}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior={native ? 'automatic' : 'never'}
      contentContainerStyle={{ paddingBottom: native ? 24 : insets.bottom + (pane ? 24 : 120) }}
      renderSectionHeader={({ section }) =>
        section.title ? (
          <SectionTitle title={section.title} style={styles.sectionHeader} />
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
          <Txt color={colors.secondaryText} style={styles.noMatches}>
            No matches
          </Txt>
        ) : undefined
      }
    />
  );

  // The list is the screen's own first view on a phone, with no wrapper: iOS collapses the large
  // title, blurs the bar and minimises the tab bar by tracking that view.
  if (native) {
    return (
      <>
        {list}
        {nativeHeader}
      </>
    );
  }
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {topBar}
      {list}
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
  title: { marginTop: 2, paddingHorizontal: spacing.screenMargin },
  paneTitle: { flexShrink: 1, paddingLeft: 4 },
  paneSelected: { paddingHorizontal: spacing.screenMargin, paddingTop: 2 },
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
    paddingVertical: 0,
    outlineColor: 'transparent',
    outlineWidth: 0,
  },
  sectionHeader: { paddingTop: 22 },
  untitled: { height: 18 },
  noMatches: { textAlign: 'center', marginTop: 40 },
});
