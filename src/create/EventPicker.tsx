// The events to choose from (DESIGN.md, "Editor" › "Picker row"): a sheet over the Editor with
// search, the events by day, each with its calendar's colour, and an .ics file as another way in.
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type EventChoice,
  eventChoiceTime,
  eventSections,
  importPayload,
  matchesEvent,
} from '@/core';
import { GroupedSection } from '@/ui/grouped';
import { NoticeView, useNotice } from '@/ui/Notice';
import { SectionTitle } from '@/ui/SectionTitle';
import { NATIVE_HEADER, useNativeSearchBarColors } from '@/ui/TabStack';
import { groupedList, radii, rowPressFeedback, spacing, typography, useTheme } from '@/ui/theme';
import { useToolbarIcons } from '@/ui/toolbarIcon';
import { Txt } from '@/ui/Txt';
import { useSideInsets } from '@/ui/useSideInsets';

import { BarButton, type Choice, Segmented } from './controls';
import { readDeviceEvents } from './deviceCalendar';
import { useActiveEditorSession } from './EditorSession';
import { pickEventFile } from './eventFile';
import { heldFileEvents } from './heldEvents';
import { pendingImportRoute } from './pendingImport';
import { PickerRow } from './PickerRow';
import { NO_EVENTS_IN_FILE } from './useEventRows';
import { usePicker } from './usePicker';

type Show = 'upcoming' | 'past';
const SHOWS: readonly Choice<Show>[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
];

export function EventPicker({ from }: { from: 'device' | 'file' | 'share' }) {
  const fromFile = from !== 'device';
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const sides = useSideInsets(MAX_WIDTH);
  const searchBarColors = useNativeSearchBarColors();
  const icons = useToolbarIcons({ close: 'xmark' }, colors.text);
  const { setState } = useActiveEditorSession();
  const { notice, show: showNotice } = useNotice(3000);
  const [now] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<Show>('upcoming');
  const [file, setFile] = useState(() => (fromFile ? heldFileEvents() : null));
  const [device, setDevice] = useState<readonly EventChoice[]>([]);
  const [status, setStatus] = useState<'reading' | 'read' | 'failed'>(
    fromFile ? 'read' : 'reading'
  );

  useEffect(() => {
    if (fromFile) return;
    const reading = new AbortController();
    const settle = (as: 'read' | 'failed') => () => {
      if (!reading.signal.aborted) setStatus(as);
    };
    readDeviceEvents(now, reading.signal, setDevice).then(settle('read'), settle('failed'));
    return () => reading.abort();
  }, [fromFile, now]);

  // A second tap as the sheet closes would go back again, out of the Editor.
  const chosen = useRef(false);
  const choose = (choice: EventChoice) => {
    if (chosen.current) return;
    chosen.current = true;
    if (from === 'share') {
      // Nothing is under the list but what was open before: the Editor takes its place.
      router.replace(pendingImportRoute({ type: 'event', text: choice.text() }));
      return;
    }
    setState((s) => (s ? importPayload(s, choice.text()) : s));
    router.back();
  };

  const picker = usePicker(async () => {
    const choices = await pickEventFile().catch(() => []);
    if (!choices) return;
    if (choices.length === 0) {
      showNotice(NO_EVENTS_IN_FILE);
      // Android reads the notice out as it appears.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(NO_EVENTS_IN_FILE);
    } else if (choices.length === 1) choose(choices[0]);
    else setFile(choices);
  });

  const searching = query.trim() !== '';
  const choices = file ?? device;
  const sections = useMemo(() => {
    const found = searching ? choices.filter((c) => matchesEvent(c, query)) : choices;
    if (file) return eventSections(found, 'all', now);
    // A search looks through both, what is coming first.
    return searching
      ? [...eventSections(found, 'upcoming', now), ...eventSections(found, 'past', now)]
      : eventSections(found, show, now);
  }, [choices, file, searching, query, show, now]);

  const header =
    file || searching ? null : (
      <View>
        <GroupedSection>
          <PickerRow icon="file" label="Choose an .ics file" {...picker} />
        </GroupedSection>
        <View style={styles.switch}>
          <Segmented<Show>
            options={SHOWS}
            value={show}
            onChange={setShow}
            accessibilityLabel="Show events"
            track={colors.searchField}
          />
        </View>
      </View>
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {NATIVE_HEADER ? (
        <>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              icon={icons.close}
              accessibilityLabel="Cancel"
              onPress={() => router.back()}
            />
          </Stack.Toolbar>
          <Stack.SearchBar
            {...searchBarColors}
            placeholder="Search events"
            autoCapitalize="none"
            hideWhenScrolling={false}
            onChangeText={(e) => setQuery(e.nativeEvent.text)}
          />
        </>
      ) : (
        <View style={[styles.topBar, { marginTop: insets.top + 8 }]}>
          <View style={styles.barSide}>
            <BarButton label="Cancel" onPress={() => router.back()} />
          </View>
          <Txt accessibilityRole="header" variant="headline">
            Events
          </Txt>
          <View style={styles.barSide} />
        </View>
      )}
      <SectionList
        sections={sections}
        keyExtractor={(c) => c.key}
        ListHeaderComponent={header ?? undefined}
        stickySectionHeadersEnabled={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior={NATIVE_HEADER ? 'automatic' : 'never'}
        contentContainerStyle={[styles.list, sides, { paddingBottom: insets.bottom + 24 }]}
        renderSectionHeader={({ section }) => (
          <SectionTitle title={section.title} style={styles.sectionHeader} />
        )}
        renderItem={({ item, index, section }) => (
          <EventRow
            choice={item}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => choose(item)}
          />
        )}
        ListEmptyComponent={
          file || status !== 'reading' ? (
            <Txt color={colors.secondaryText} style={styles.empty}>
              {status === 'failed'
                ? 'Can’t read your calendars'
                : searching
                  ? 'No matches'
                  : 'No events'}
            </Txt>
          ) : (
            <ActivityIndicator
              size={Platform.OS === 'ios' ? 'small' : 'large'}
              color={colors.accentText}
              accessibilityLabel="Loading"
              style={styles.empty}
            />
          )
        }
      />
      <NoticeView notice={notice} bottom={insets.bottom + 24} />
    </View>
  );
}

function EventRow({
  choice,
  first,
  last,
  onPress,
}: {
  choice: EventChoice;
  first: boolean;
  last: boolean;
  onPress(): void;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const press = rowPressFeedback(colors);
  const title = choice.title || 'No title';
  const detail = [eventChoiceTime(choice), choice.location].filter((s) => s !== '');
  const top = first ? radii.groupedCard : groupedList.innerRadius;
  const bottom = last ? radii.groupedCard : groupedList.innerRadius;
  // Level with the title's first line, whatever its size.
  const dotTop = ((typography.body.lineHeight ?? 22) * fontScale - DOT) / 2;
  return (
    <View
      style={[
        styles.outer,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: top,
          borderTopRightRadius: top,
          borderBottomLeftRadius: bottom,
          borderBottomRightRadius: bottom,
          marginTop: first ? 0 : groupedList.rowGap,
        },
      ]}
    >
      {!first && !groupedList.segmented ? (
        <View
          style={[
            styles.separator,
            { backgroundColor: colors.separator },
            choice.color ? styles.afterDot : null,
          ]}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, ...detail, choice.calendar].filter(Boolean).join(', ')}
        onPress={onPress}
        {...press.ripple}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: press.pressedFill }]}
      >
        {choice.color ? (
          <View style={[styles.dot, { backgroundColor: choice.color, marginTop: dotTop }]} />
        ) : null}
        <View style={styles.text}>
          <Txt numberOfLines={2}>{title}</Txt>
          {detail.length > 0 ? (
            <Txt variant="footnote" color={colors.secondaryText} numberOfLines={2}>
              {detail.join(' · ')}
            </Txt>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const MAX_WIDTH = 680;
const DOT = 10;
const DOT_GAP = 12;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.screenMargin,
  },
  // Equal sides keep the title in the middle.
  barSide: { flex: 1, alignItems: 'flex-start' },
  // As wide as the Editor's form.
  list: { width: '100%', alignSelf: 'center' },
  switch: { marginHorizontal: spacing.screenMargin, marginTop: 16 },
  sectionHeader: { paddingTop: 22 },
  empty: { textAlign: 'center', marginTop: 40, marginHorizontal: spacing.screenMargin },
  outer: { marginHorizontal: spacing.screenMargin, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.rowPadding },
  afterDot: { marginLeft: spacing.rowPadding + DOT + DOT_GAP },
  row: {
    flexDirection: 'row',
    gap: DOT_GAP,
    minHeight: spacing.rowMinHeight,
    paddingVertical: 9,
    paddingHorizontal: spacing.rowPadding,
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  text: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' },
});
