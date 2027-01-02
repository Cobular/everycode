// Create (DESIGN.md, "Create"): start with a data type, start with a format (or browse all of
// them), and the codes made recently with Duplicate.
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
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
import { Button } from '@/ui/Button';
import { ACCESSIBILITY_TEXT } from '@/create/textSize';
import { TypeIcon } from '@/create/TypeIcon';
import { rememberCodes } from '@/data/codeMemory';
import { useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { useLibraryLock } from '@/lock/LibraryLock';
import { CodeImage, StoredCodeImage } from '@/render';
import { Icon } from '@/ui/Icon';
import { NATIVE_HEADER } from '@/ui/TabStack';
import { glass, radii, rowPressFeedback, spacing, typography, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { useSideInsets } from '@/ui/useSideInsets';
import { useIsWide } from '@/wide/useIsWide';

const START_FORMATS = startFormats();

const rows = <T,>(list: readonly T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Room above the large title, where a navigation bar would sit. */
const TOP_CLEARANCE = 44;
const TILE_PADDING = 12;

const MATERIAL = Platform.OS === 'android';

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
      .then((r) => {
        if (cancelled) return;
        const recent = recentCreated(r.codes);
        rememberCodes(recent);
        setCodes(recent);
      })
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
  const { fontScale } = useWindowDimensions();
  const press = rowPressFeedback(colors);
  const pressable = (pressed: boolean) => ({
    backgroundColor: pressed && !MATERIAL ? colors.controlFill : colors.card,
  });
  const insets = useSafeAreaInsets();
  const sides = useSideInsets();
  const lock = useLibraryLock();
  const recent = useRecentCreated();
  // In the wide layout Create sits beside the sidebar, with no tab bar above it.
  const wide = useIsWide();
  // Phone, iOS and Android: the tab stack's native large-title header.
  const native = NATIVE_HEADER && !embedded && !wide;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={
        native
          ? [sides, { paddingBottom: 24 }]
          : {
              paddingTop: insets.top + (wide ? 20 : TOP_CLEARANCE),
              paddingBottom: insets.bottom + BOTTOM_CLEARANCE,
            }
      }
      contentInsetAdjustmentBehavior={native ? 'automatic' : 'never'}
    >
      {native ? (
        <Stack.Screen options={{ title: 'Create' }} />
      ) : (
        <Text
          accessibilityRole="header"
          style={[typography.largeTitle, styles.title, { color: colors.text }]}
        >
          Create
        </Text>
      )}

      <SectionHeader title="Start with a data type" first inset={spacing.screenMargin} />
      <View style={styles.grid}>
        {rows(DATA_TYPES, MATERIAL && fontScale >= ACCESSIBILITY_TEXT ? 2 : 3).map((row, r) => (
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
                {...press.ripple}
                style={({ pressed }) => [styles.tile, pressable(pressed)]}
              >
                <View style={styles.tileIcon}>
                  <TypeIcon type={t.id} color={colors.accentText} />
                </View>
                <Txt variant="subheadline" numberOfLines={1}>
                  {t.label}
                </Txt>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <SectionHeader title="Start with a format" inset={spacing.screenMargin} />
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
            {...press.ripple}
            style={({ pressed }) => [styles.formatTile, pressable(pressed)]}
          >
            <View style={[styles.formatThumb, { backgroundColor: colors.codeTile }]}>
              <CodeImage
                format={f.id}
                text={f.input.example}
                options={{ quietZone: false }}
                width={76}
                height={52}
                lazy
              />
            </View>
            <Txt variant="footnote" numberOfLines={1}>
              {f.name}
            </Txt>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/formats')}
        {...press.ripple}
        style={({ pressed }) => [styles.browse, pressable(pressed)]}
      >
        <Txt style={styles.flex}>Browse all formats</Txt>
        <Txt color={colors.secondaryText}>{FORMATS.length}</Txt>
        {MATERIAL ? null : (
          <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
        )}
      </Pressable>

      {recent.length > 0 && !lock.locked ? (
        <>
          <SectionHeader title="Made recently" inset={spacing.screenMargin} />
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            {recent.map((code, i) => (
              <View key={code.id}>
                {i > 0 && <Separator inset={spacing.rowPadding + 46 + 12} />}
                <View style={styles.recentRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={displayName(code)}
                    onPress={() =>
                      embedded
                        ? embedded.onOpenCode(code.id)
                        : router.push({ pathname: '/code/[id]', params: { id: code.id } })
                    }
                    {...press.ripple}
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
                        lazy
                      />
                    </View>
                    <View style={styles.flex}>
                      <Txt numberOfLines={1}>{displayName(code)}</Txt>
                      <Txt variant="footnote" color={colors.secondaryText} numberOfLines={1}>
                        {codeSecondaryLine(code)}
                      </Txt>
                    </View>
                  </Pressable>
                  <Button
                    label="Duplicate"
                    variant="plain"
                    onPress={() =>
                      router.push({
                        pathname: '/editor',
                        params: editorParams({ kind: 'duplicate', id: code.id }),
                      })
                    }
                  />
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
  title: { paddingHorizontal: spacing.screenMargin, marginTop: 2 },
  grid: { paddingHorizontal: spacing.screenMargin, gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 82,
    gap: 8,
    borderRadius: radii.tile,
    overflow: 'hidden',
    paddingTop: 12,
    paddingHorizontal: TILE_PADDING,
    paddingBottom: 10,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  tileIcon: { height: 28, justifyContent: 'center' },
  strip: { paddingHorizontal: spacing.screenMargin, gap: 10 },
  formatTile: {
    width: 104,
    minHeight: 112,
    gap: 8,
    borderRadius: radii.tile,
    overflow: 'hidden',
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
  browse: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 10,
    minHeight: 52,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.rowPadding,
    gap: 10,
  },
  flex: { flex: 1, minWidth: 0 },
  card: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.rowPadding,
    gap: 12,
  },
  recentMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: spacing.rowPadding,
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
});
