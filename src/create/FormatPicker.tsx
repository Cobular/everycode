// The Format picker (DESIGN.md, "Format picker"): a large title with the count, search, the
// All / Scan & create / Create only switch, Common with thumbnails and its one-line use, then
// every format by category with SCAN and CREATE pills.
//
// Browsing (Create, Settings) lists every format; tapping one that can be created calls
// `onPick` (Create starts an editor; Settings passes none, so rows only inform). Picking for
// the Editor passes `allowed` (the formats that can carry its data) and `current`.
import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextStyle,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { type FormatFilter, pickerCount, type PickerRow, pickerSections } from '@/core';
import { CodeImage } from '@/render';
import { Icon } from '@/ui/Icon';
import { radii, spacing, typography, useTheme } from '@/ui/theme';

import { AbilityPills, Card, type Choice, SectionHeader, Segmented, Separator } from './controls';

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
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FormatFilter>('all');
  const allowedSet = useMemo(() => (allowed ? new Set(allowed) : null), [allowed]);
  const sections = useMemo(
    () => pickerSections({ query, filter, allowed: allowedSet }),
    [query, filter, allowedSet]
  );
  const count = pickerCount({ filter, allowed: allowedSet });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: insets.bottom + 40 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Text
        accessibilityRole="header"
        style={[typography.largeTitle, styles.title, { color: colors.text }]}
      >
        Formats
      </Text>
      <Text style={[styles.count, { color: colors.secondaryText }]}>
        {count} {count === 1 ? 'format' : 'formats'}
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
          style={[styles.searchInput, NO_OUTLINE, { color: colors.text }]}
        />
      </View>

      <View style={styles.switch}>
        <Segmented<FormatFilter>
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Show formats"
          track={colors.searchField}
        />
      </View>

      {sections.map((section) => (
        <View key={section.key}>
          <SectionHeader title={section.title} />
          <Card>
            {section.rows.map((row, i) => (
              <View key={row.format.id}>
                {i > 0 && <Separator inset={section.common ? 84 : 16} />}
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
    </ScrollView>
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
            accessibilityLabel={row.name}
          />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text
          style={[common ? typography.rowTitle : styles.plainName, { color: colors.text }]}
          numberOfLines={1}
        >
          {row.name}
        </Text>
        {row.use ? (
          <Text style={[typography.secondary, { color: colors.secondaryText }]} numberOfLines={2}>
            {row.use}
          </Text>
        ) : null}
      </View>
      {checked ? <Icon name="check" size={20} color={colors.accentText} /> : null}
      <View style={common ? styles.pillsColumn : styles.pillsRow}>
        <AbilityPills scan={row.scan} create={row.create} />
      </View>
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
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: colors.controlFill }]}
    >
      {body}
    </Pressable>
  );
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

// Web's focus ring; the search field is the control (React Native's types lack 'none').
const NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

const styles = StyleSheet.create({
  title: { paddingHorizontal: 20, marginTop: 2 },
  count: { paddingHorizontal: 20, paddingTop: 2, fontSize: 15 },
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
  searchInput: { flex: 1, fontSize: 16, minWidth: 0, height: 38 },
  switch: { marginHorizontal: spacing.screenMargin, marginTop: 10 },
  commonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingLeft: 16,
    paddingRight: 14,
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
  plainName: { fontSize: 15 },
  pillsColumn: { gap: 4, alignItems: 'flex-end' },
  pillsRow: { flexDirection: 'row', gap: 4 },
});
