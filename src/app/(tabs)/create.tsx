// Create (DESIGN.md, "Create"): start with a data type, start with a format (or browse all of
// them), and the codes made recently with Duplicate.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Code,
  codeSecondaryLine,
  DATA_TYPES,
  displayName,
  editorParams,
  FORMATS,
  recentCreated,
  RECENT_LIMIT,
  startFormats,
} from '@/core';
import { SectionHeader, Separator } from '@/create/controls';
import { TypeIcon } from '@/create/TypeIcon';
import { useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { useLibraryLock } from '@/lock/LibraryLock';
import { CodeImage, StoredCodeImage } from '@/render';
import { Icon } from '@/ui/Icon';
import { glass, radii, spacing, typography, useTheme } from '@/ui/theme';
import { useIsWide } from '@/wide/useIsWide';

const START_FORMATS = startFormats();

const rows = <T,>(list: readonly T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Room above the large title: the web tab bar floats at the top. */
const TOP_CLEARANCE = Platform.select({ web: 84, default: 44 });

/** Room for the floating tab bar (DESIGN.md, "Glass"). */
const BOTTOM_CLEARANCE = Platform.select({
  ios: glass.tabBar.height + glass.tabBar.bottomOffset + 16,
  default: 24,
});

function useRecentCreated(): Code[] {
  const store = useCodeStore();
  const revision = useLibraryRevision();
  const [codes, setCodes] = useState<Code[]>([]);
  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    store
      .listCodes({ filter: 'created', sort: 'recent', limit: RECENT_LIMIT * 2 })
      .then((r) => !cancelled && setCodes(recentCreated(r.codes)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store, revision]);
  return codes;
}

export interface CreateScreenProps {
  /** In the wide layout: opens a code in the shell's detail pane instead of a new screen. */
  embedded?: { onOpenCode: (id: string) => void };
}

export default function CreateScreen({ embedded }: CreateScreenProps = {}) {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const lock = useLibraryLock();
  const recent = useRecentCreated();
  // In the wide layout Create sits beside the sidebar, with no tab bar above it.
  const wide = useIsWide();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + (wide ? 20 : TOP_CLEARANCE),
        paddingBottom: insets.bottom + BOTTOM_CLEARANCE,
      }}
      contentInsetAdjustmentBehavior="never"
    >
      <Text
        accessibilityRole="header"
        style={[typography.largeTitle, styles.title, { color: colors.text }]}
      >
        Create
      </Text>

      <SectionHeader title="Start with a data type" first />
      <View style={styles.grid}>
        {rows(DATA_TYPES, 3).map((row, r) => (
          <View key={r} style={styles.gridRow}>
            {row.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityLabel={t.label}
                onPress={() =>
                  router.push({
                    pathname: '/editor',
                    params: editorParams({ kind: 'type', type: t.id }),
                  })
                }
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: pressed ? colors.controlFill : colors.card },
                ]}
              >
                <View style={[styles.tileIcon, { backgroundColor: colors.accentTint }]}>
                  <TypeIcon type={t.id} color={colors.accentText} />
                </View>
                <Text style={[styles.tileLabel, { color: colors.text }]} numberOfLines={1}>
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <SectionHeader title="Start with a format" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
      >
        {START_FORMATS.map((f) => (
          <Pressable
            key={f.id}
            accessibilityRole="button"
            accessibilityLabel={f.name}
            onPress={() =>
              router.push({
                pathname: '/editor',
                params: editorParams({ kind: 'format', format: f.id }),
              })
            }
            style={({ pressed }) => [
              styles.formatTile,
              { backgroundColor: pressed ? colors.controlFill : colors.card },
            ]}
          >
            <View style={[styles.formatThumb, { backgroundColor: colors.codeTile }]}>
              <CodeImage
                format={f.id}
                text={f.input.example}
                options={{ quietZone: false }}
                width={76}
                height={52}
              />
            </View>
            <Text style={[styles.formatLabel, { color: colors.text }]} numberOfLines={1}>
              {f.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/formats')}
        style={({ pressed }) => [
          styles.browse,
          { backgroundColor: pressed ? colors.controlFill : colors.card },
        ]}
      >
        <Text style={[typography.rowTitle, styles.flex, { color: colors.text }]}>
          Browse all formats
        </Text>
        <Text style={[styles.count, { color: colors.secondaryText }]}>{FORMATS.length}</Text>
        <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
      </Pressable>

      {recent.length > 0 && !lock.locked ? (
        <>
          <SectionHeader title="Made recently" />
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            {recent.map((code, i) => (
              <View key={code.id}>
                {i > 0 && <Separator inset={72} />}
                <View style={styles.recentRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={displayName(code)}
                    onPress={() =>
                      embedded
                        ? embedded.onOpenCode(code.id)
                        : router.push({ pathname: '/code/[id]', params: { id: code.id } })
                    }
                    style={styles.recentMain}
                  >
                    <View
                      style={[
                        styles.thumb,
                        { backgroundColor: colors.codeTile, borderColor: colors.separator },
                      ]}
                    >
                      <StoredCodeImage
                        code={code}
                        options={{ ...code.renderOptions, quietZone: false }}
                        width={36}
                        height={36}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[typography.rowTitle, { color: colors.text }]} numberOfLines={1}>
                        {displayName(code)}
                      </Text>
                      <Text
                        style={[typography.secondary, { color: colors.secondaryText }]}
                        numberOfLines={1}
                      >
                        {codeSecondaryLine(code)}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Duplicate ${displayName(code)}`}
                    hitSlop={8}
                    onPress={() =>
                      router.push({
                        pathname: '/editor',
                        params: editorParams({ kind: 'duplicate', id: code.id }),
                      })
                    }
                  >
                    {({ pressed }) => (
                      <Text
                        style={[
                          styles.duplicate,
                          { color: colors.accentText, opacity: pressed ? 0.5 : 1 },
                        ]}
                      >
                        Duplicate
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: 20, marginTop: 2 },
  grid: { paddingHorizontal: spacing.screenMargin, gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    height: 82,
    borderRadius: radii.tile,
    paddingTop: 12,
    paddingHorizontal: 12,
    paddingBottom: 10,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 14, fontWeight: '600' },
  strip: { paddingHorizontal: spacing.screenMargin, gap: 10 },
  formatTile: {
    width: 104,
    height: 112,
    borderRadius: radii.tile,
    paddingTop: 10,
    paddingHorizontal: 8,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formatThumb: {
    width: 88,
    height: 64,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  formatLabel: { fontSize: 13, fontWeight: '600' },
  browse: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 10,
    height: 52,
    borderRadius: radii.groupedCard,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  count: { fontSize: 15 },
  flex: { flex: 1, minWidth: 0 },
  card: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 14,
    gap: 12,
  },
  recentMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: radii.codeThumbnail,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  duplicate: { fontSize: 15, fontWeight: '600' },
});
