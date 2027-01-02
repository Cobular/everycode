// The Format picker (DESIGN.md, "Format picker"): the native header with search (web draws its
// own title and field), the All / Scan & create / Create only switch and the count, Common with
// thumbnails and its one-line use, then every format by category, each saying whether it can be
// scanned.
//
// Browsing (Create, Settings) lists every format; tapping one that can be created calls
// `onPick` (Create starts an editor; Settings passes none, so rows only inform). Picking for
// the Editor passes `allowed` (the formats that can carry its data) and `current`.
import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextStyle, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { type FormatFilter, pickerCount, type PickerRow, pickerSections } from '@/core';
import { CodeImage } from '@/render';
import { Icon } from '@/ui/Icon';
import { KeyboardScrollView } from '@/ui/KeyboardScrollView';
import { NATIVE_HEADER, useNativeSearchBarColors } from '@/ui/TabStack';
import { groupedList, radii, rowPressFeedback, spacing, typography, useTheme } from '@/ui/theme';

import { Txt } from '@/ui/Txt';
import { useSideInsets } from '@/ui/useSideInsets';

import { Card, type Choice, SectionHeader, Segmented, Separator } from './controls';

const FILTERS: readonly Choice<FormatFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'scan-and-create', label: 'Scan & create' },
  { value: 'create-only', label: 'Create only' },
];

export interface FormatPickerProps {
  /** Only these formats are listed (the Editor's Format row). */
  allowed?: readonly string[] | null;
  /** The Editor's current format, marked with a check. */
  current?: string;
  onPick?(formatId: string): void;
  /** Room above the title (a header or a top bar sits there). */
  topInset?: number;
}

export function FormatPicker({ allowed, current, onPick, topInset = 0 }: FormatPickerProps) {
  const { colors } = useTheme();
  const searchBarColors = useNativeSearchBarColors();
  const insets = useSafeAreaInsets();
  const sides = useSideInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FormatFilter>('all');
  const allowedSet = useMemo(() => (allowed ? new Set(allowed) : null), [allowed]);
  const sections = useMemo(
    () => pickerSections({ query, filter, allowed: allowedSet }),
    [query, filter, allowedSet]
  );
  const count = pickerCount({ filter, allowed: allowedSet });

  const countLine = `${count} ${count === 1 ? 'format' : 'formats'}`;

  return (
    <KeyboardScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: NATIVE_HEADER ? 0 : topInset,
        paddingBottom: insets.bottom + 40,
        ...sides,
      }}
      contentInsetAdjustmentBehavior={NATIVE_HEADER ? 'automatic' : 'never'}
      keyboardDismissMode="on-drag"
    >
      {NATIVE_HEADER ? (
        <>
          <Stack.Screen options={{ title: 'Formats', headerLargeTitle: true }} />
          <Stack.SearchBar
            {...searchBarColors}
            placeholder="Search formats"
            autoCapitalize="none"
            hideWhenScrolling={false}
            onChangeText={(e) => setQuery(e.nativeEvent.text)}
          />
        </>
      ) : (
        <>
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, styles.title, { color: colors.text }]}
          >
            Formats
          </Text>
          <View style={[styles.search, { backgroundColor: colors.searchField }]}>
            <SearchGlyph color={colors.secondaryText} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search formats"
              placeholderTextColor={colors.secondaryText}
              accessibilityLabel="Search formats"
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              style={[typography.body, styles.searchInput, NO_OUTLINE, { color: colors.text }]}
            />
          </View>
        </>
      )}

      <View style={styles.switch}>
        <Segmented<FormatFilter>
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Show formats"
          track={colors.searchField}
        />
      </View>
      <Txt variant="footnote" color={colors.secondaryText} style={styles.count}>
        {countLine}
      </Txt>

      {sections.map((section) => (
        <View key={section.key}>
          <SectionHeader title={section.title} />
          <Card style={SEGMENTED && styles.segments}>
            {section.rows.map((row, i) => (
              <View
                key={row.format.id}
                style={SEGMENTED && [styles.segment, { backgroundColor: colors.card }]}
              >
                {i > 0 && !SEGMENTED && (
                  <Separator
                    inset={section.common ? spacing.rowPadding + 70 : spacing.rowPadding}
                  />
                )}
                <FormatRow
                  row={row}
                  common={section.common}
                  checked={row.format.id === current}
                  onPress={onPick && row.selectable ? () => onPick(row.format.id) : undefined}
                />
              </View>
            ))}
          </Card>
        </View>
      ))}
    </KeyboardScrollView>
  );
}

function FormatRow({
  row,
  common,
  checked,
  onPress,
}: {
  row: PickerRow;
  common: boolean;
  checked: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const press = rowPressFeedback(colors);
  const body = (
    <>
      {common ? (
        <View
          style={[
            styles.thumb,
            { borderColor: colors.separator, backgroundColor: colors.codeTile },
          ]}
        >
          <CodeImage
            format={row.format.id}
            text={row.format.input.example}
            options={{ quietZone: false }}
            width={46}
            height={34}
            lazy
            accessibilityLabel={row.name}
          />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Txt numberOfLines={1}>{row.name}</Txt>
        <Txt
          variant="footnote"
          color={colors.secondaryText}
          numberOfLines={SEGMENTED ? undefined : 2}
        >
          {[row.use, abilityLabel(row)].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      {checked ? <Icon name="checkmark" size={18} color={colors.accentText} weight={2.2} /> : null}
    </>
  );
  const rowStyle = common ? styles.commonRow : styles.row;
  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={rowLabel(row)}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rowLabel(row)}
      accessibilityState={{ selected: checked }}
      onPress={onPress}
      {...press.ripple}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: press.pressedFill }]}
    >
      {body}
    </Pressable>
  );
}

/** Whether a format can be scanned (DESIGN.md, "Format picker"). */
function abilityLabel(row: PickerRow): string {
  if (row.scan && row.create) return 'Scan & create';
  return row.create ? 'Create only' : 'Scan only';
}

function rowLabel(row: PickerRow): string {
  const can = [row.scan && 'scan', row.create && 'create'].filter(Boolean).join(' and ');
  return `${row.name}${row.use ? `, ${row.use}` : ''}, ${can}`;
}

function SearchGlyph({ color }: { color: string }) {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    >
      <Circle cx={10.5} cy={10.5} r={6} />
      <Path d="M15 15l5 5" />
    </Svg>
  );
}

/** Android: a segmented list, as everywhere else (DESIGN.md, "Lists"). */
const SEGMENTED = groupedList.segmented;

// Web's focus ring; the search field is the control (React Native's types lack 'none').
const NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

const styles = StyleSheet.create({
  segments: { gap: groupedList.rowGap, backgroundColor: 'transparent' },
  segment: { borderRadius: groupedList.innerRadius, overflow: 'hidden' },
  title: { paddingHorizontal: spacing.screenMargin, marginTop: 2 },
  count: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 8 },
  search: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 12,
    height: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  searchInput: { flex: 1, minWidth: 0, height: 38, paddingVertical: 0 },
  switch: { marginHorizontal: spacing.screenMargin, marginTop: 10 },
  commonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: spacing.rowPadding,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: SEGMENTED ? spacing.rowMinHeight : 44,
    paddingVertical: 8,
    paddingHorizontal: spacing.rowPadding,
  },
  thumb: {
    width: 58,
    height: 46,
    borderRadius: radii.codeThumbnail,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
});
