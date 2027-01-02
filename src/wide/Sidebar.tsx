// The wide layout's sidebar (DESIGN.md, "Layout and navigation"): Scan, Library and Create,
// the library filters with counts, and Settings at the bottom.
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { LIBRARY_FILTERS, type LibraryFilterId } from '@/core';
import type { FilterCounts } from '@/data/store';
import { Icon, type IconName } from '@/ui/Icon';
import { emphasized, font, useTheme } from '@/ui/theme';

import type { WideSection } from './model';

export const SIDEBAR_WIDTH = 232;

const SECTIONS: readonly { id: WideSection; label: string; icon: IconName }[] = [
  { id: 'scan', label: 'Scan', icon: 'viewfinder' },
  { id: 'library', label: 'Library', icon: 'books' },
  { id: 'create', label: 'Create', icon: 'plus-square' },
];

/** The app mark's simple drawing (assets/brand/mark-simple.svg), white on the accent tile. */
function BrandMark({ size }: { size: number }) {
  const { colors } = useTheme();
  const bars: [number, number][] = [
    [54, 6],
    [63, 3],
    [69, 6],
    [78, 4],
  ];
  const stacked: [number, number, number][] = [
    [54, 54, 5],
    [62, 54, 9],
    [74, 54, 8],
    [54, 64.5, 5],
    [62, 64.5, 4],
    [69, 64.5, 13],
    [54, 75, 5],
    [62, 75, 11],
    [76, 75, 6],
  ];
  return (
    <View
      style={[styles.mark, { width: size, height: size, backgroundColor: colors.accent }]}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" fill="#FFFFFF">
        <Path
          fillRule="evenodd"
          d="M23 18h18a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5V23a5 5 0 0 1 5-5zM24.5 24.5v15h15v-15zM29 29h6v6h-6z"
        />
        {bars.map(([x, w]) => (
          <Rect key={x} x={x} y={18} width={w} height={28} rx={1.4} />
        ))}
        {[
          [25, 61],
          [39, 61],
          [25, 75],
          [39, 75],
        ].map(([cx, cy]) => (
          <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={4.6} />
        ))}
        {stacked.map(([x, y, w]) => (
          <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={7} rx={1.2} />
        ))}
      </Svg>
    </View>
  );
}

export function Sidebar({
  section,
  filter,
  counts,
  topInset,
  onSection,
  onFilter,
  onSettings,
}: {
  section: WideSection;
  filter: LibraryFilterId;
  counts: FilterCounts | null;
  topInset: number;
  onSection(section: WideSection): void;
  onFilter(filter: LibraryFilterId): void;
  onSettings(): void;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const raised = dark ? colors.controlFill : colors.card;
  return (
    <View
      style={[
        styles.sidebar,
        {
          paddingTop: topInset + 18,
          backgroundColor: dark ? colors.card : SIDEBAR_LIGHT,
          borderRightColor: dark ? colors.separator : '#D1D1D6',
        },
      ]}
    >
      <View style={styles.brand}>
        <BrandMark size={30} />
        <Text style={[styles.brandText, { color: colors.text }]}>Everycode</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View accessibilityRole="tablist" style={styles.group}>
          {SECTIONS.map((s) => {
            const on = s.id === section;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => onSection(s.id)}
                style={({ pressed, hovered }) => [
                  styles.navItem,
                  on
                    ? { backgroundColor: colors.accentTint }
                    : (pressed || hovered) && { backgroundColor: hoverFill(dark) },
                ]}
              >
                <Icon name={s.icon} size={20} color={on ? colors.accentText : colors.text} />
                <Text
                  style={[
                    styles.navText,
                    {
                      color: on ? colors.accentText : colors.text,
                      fontWeight: on ? emphasized : '400',
                    },
                  ]}
                >
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text
          accessibilityRole="header"
          style={[styles.filtersHeader, { color: colors.secondaryText }]}
        >
          Filters
        </Text>
        <View style={styles.group}>
          {LIBRARY_FILTERS.map((f) => {
            const on = section === 'library' && f.id === filter;
            const count = counts?.[f.id];
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityLabel={count === undefined ? f.label : `${f.label}, ${count}`}
                accessibilityState={{ selected: on }}
                onPress={() => onFilter(f.id)}
                style={({ pressed, hovered }) => [
                  styles.filter,
                  on
                    ? { backgroundColor: raised }
                    : (pressed || hovered) && { backgroundColor: hoverFill(dark) },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.filterText,
                    { color: colors.text, fontWeight: on ? emphasized : '400' },
                  ]}
                >
                  {f.label}
                </Text>
                {count !== undefined && (
                  <Text style={[styles.count, { color: colors.secondaryText }]}>{count}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {Platform.OS === 'web' && (
        <View style={[styles.drop, { borderColor: dark ? '#636366' : '#AEAEB2' }]}>
          <Icon name="photo" size={20} color={colors.secondaryText} />
          <Text style={[styles.dropTitle, { color: colors.text }]}>Drop or paste an image</Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onSettings}
        style={({ pressed, hovered }) => [
          styles.navItem,
          styles.settings,
          (pressed || hovered) && { backgroundColor: hoverFill(dark) },
        ]}
      >
        <Icon name="gear" size={20} color={colors.text} />
        <Text style={[styles.navText, { color: colors.text }]}>Settings</Text>
      </Pressable>
    </View>
  );
}

/** Not in DESIGN.md: the visual reference's light sidebar, a step darker than the background. */
const SIDEBAR_LIGHT = '#E9E9EE';

function hoverFill(dark: boolean): string {
  return dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
}

const styles = StyleSheet.create({
  sidebar: {
    width: SIDEBAR_WIDTH,
    paddingHorizontal: 12,
    paddingBottom: 16,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
  mark: { borderRadius: 7, overflow: 'hidden' },
  brandText: font('headline'),
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16 },
  group: { gap: 2 },
  navItem: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  navText: font('subheadline'),
  filtersHeader: {
    ...font('footnote', 'emphasized'),
    paddingTop: 18,
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  filter: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  filterText: { ...font('subheadline'), flex: 1 },
  count: { ...font('footnote'), fontVariant: ['tabular-nums'] },
  drop: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
  },
  dropTitle: { ...font('footnote', 'emphasized'), textAlign: 'center' },
  settings: { marginTop: 8 },
});
