// Show code (DESIGN.md, "Show code"): white and full screen in every theme, for a checkout or
// a gate. Close, Rotate and a menu; the name and `<format> · <data>` above a large render; page
// dots and a horizontal swipe between starred codes. Brightness goes to maximum and the screen
// stays awake while it is open. "Add to Wallet" stays hidden until the pass service exists.
import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Code, displayName, getFormat, showCodeLine } from '@/core';
import { useCodeStore } from '@/data/StoreProvider';
import { exportSourceFromCode, shareCode, StoredCodeImage } from '@/render';
import { Icon } from '@/ui/Icon';
import { GlassButton, GlassSurface } from '@/ui/GlassButton';
import { NativeMenu } from '@/ui/NativeMenu';
import { font, lightColors } from '@/ui/theme';
import { useSideInsets } from '@/ui/useSideInsets';

const c = lightColors;
const KEEP_AWAKE_TAG = 'show-code';

/** Maximum brightness and no screen lock while mounted; the old brightness comes back after. */
function useBrightAndAwake() {
  useEffect(() => {
    let previous: number | null = null;
    let active = true;
    if (Platform.OS !== 'web') {
      void (async () => {
        try {
          if (!(await Brightness.isAvailableAsync())) return;
          const current = await Brightness.getBrightnessAsync();
          if (!active) return;
          previous = current;
          await Brightness.setBrightnessAsync(1);
        } catch {
          // Brightness is best effort.
        }
      })();
    }
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      active = false;
      if (previous !== null) Brightness.setBrightnessAsync(previous).catch(() => {});
      try {
        void Promise.resolve(deactivateKeepAwake(KEEP_AWAKE_TAG)).catch(() => {});
      } catch {
        // Nothing to release.
      }
    };
  }, []);
}

/** A light glass button: Show code is white in every theme. */
function RoundButton({
  onPress,
  label,
  children,
}: {
  onPress?: () => void;
  label: string;
  children: React.ReactNode;
}) {
  if (!onPress) {
    // A native menu's trigger: the menu takes the tap.
    return (
      <GlassSurface tone="light" style={styles.round} interactive>
        {children}
      </GlassSurface>
    );
  }
  return (
    <GlassButton tone="light" size={44} onPress={onPress} accessibilityLabel={label}>
      {children}
    </GlassButton>
  );
}

function Page({
  code,
  width,
  height,
  rotated,
}: {
  code: Code;
  width: number;
  height: number;
  rotated: boolean;
}) {
  const shape = getFormat(code.format)?.shape ?? 'matrix';
  const matrix = shape === 'matrix';
  // Rotated, the code is drawn along the screen's long side.
  const along = rotated ? height - 40 : width - 40;
  const across = rotated ? width - 40 : height;
  const codeWidth = matrix ? Math.min(along, across, 360) : Math.min(along, 720);
  return (
    <View style={[styles.page, { width, height }]}>
      {/* Turned sideways, the code takes the whole page; the name would sit under it. */}
      {!rotated && (
        <View style={styles.titles}>
          <Text numberOfLines={2} style={styles.name}>
            {displayName(code)}
          </Text>
          <Text numberOfLines={1} style={styles.sub}>
            {showCodeLine(code)}
          </Text>
        </View>
      )}
      <View style={rotated ? { transform: [{ rotate: '90deg' }] } : undefined}>
        <StoredCodeImage
          code={code}
          width={codeWidth}
          {...(matrix ? { height: codeWidth } : {})}
          accessibilityLabel={`${displayName(code)}, ${showCodeLine(code)}`}
        />
      </View>
    </View>
  );
}

export function ShowCodeScreen({ id }: { id: string }) {
  const router = useRouter();
  const store = useCodeStore();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const sides = useSideInsets();
  const width = windowWidth - insets.left - insets.right;
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [index, setIndex] = useState(0);
  const [rotated, setRotated] = useState(false);
  const list = useRef<FlatList<Code>>(null);

  useBrightAndAwake();

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    void Promise.all([store.getCode(id), store.listCodes({ filter: 'starred' })]).then(
      ([code, starred]) => {
        if (cancelled) return;
        const pages = starred.codes;
        if (code && !pages.some((p) => p.id === code.id)) pages.unshift(code);
        setCodes(pages);
        setIndex(
          Math.max(
            0,
            pages.findIndex((p) => p.id === id)
          )
        );
      }
    );
    return () => {
      cancelled = true;
    };
  }, [store, id]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  const current = codes?.[index];
  const pageHeight = windowHeight - insets.top - insets.bottom - 98 - 40;
  // FlatList needs the same viewability callback for its whole life.
  const [onViewable] = useState(
    () =>
      ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
        const first = viewableItems[0]?.index;
        if (typeof first === 'number') setIndex(first);
      }
  );

  const goTo = (i: number) => {
    setIndex(i);
    list.current?.scrollToIndex({ index: i, animated: true });
  };

  return (
    <View style={[styles.screen, sides, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.topBar}>
        <RoundButton onPress={close} label="Close">
          <Icon name="xmark" size={18} color={c.text} weight={2.2} />
        </RoundButton>
        <View style={styles.topRight}>
          <RoundButton onPress={() => setRotated((r) => !r)} label="Rotate">
            <Icon name="rotate" size={20} color={c.text} weight={1.9} />
          </RoundButton>
          <NativeMenu
            light
            items={
              current
                ? [
                    {
                      label: 'Details',
                      onPress: () =>
                        router.push({ pathname: '/code/[id]', params: { id: current.id } }),
                    },
                    {
                      label: 'Share image',
                      onPress: () =>
                        void shareCode(exportSourceFromCode(current), 'png').catch(() => {}),
                    },
                  ]
                : []
            }
          >
            {(open) => (
              <RoundButton onPress={open} label="More">
                <Icon name="ellipsis" size={20} color={c.text} />
              </RoundButton>
            )}
          </NativeMenu>
        </View>
      </View>

      {codes && codes.length > 0 ? (
        <FlatList
          ref={list}
          data={codes}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          extraData={rotated}
          renderItem={({ item }) => (
            <Page code={item} width={width} height={pageHeight} rotated={rotated} />
          )}
          style={styles.list}
        />
      ) : (
        <View style={styles.list} />
      )}

      <View style={styles.dots}>
        {codes && codes.length > 1
          ? codes.map((p, i) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={displayName(p)}
                accessibilityState={{ selected: i === index }}
                onPress={() => goTo(i)}
                hitSlop={6}
                style={[styles.dot, i === index ? styles.dotOn : styles.dotOff]}
              />
            ))
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRight: { flexDirection: 'row', gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22 },
  list: { flex: 1 },
  page: { alignItems: 'center', justifyContent: 'center', gap: 28, paddingHorizontal: 20 },
  titles: { alignItems: 'center', gap: 4, maxWidth: 600 },
  name: { ...font('title1', 'bold'), color: c.text, textAlign: 'center' },
  sub: { ...font('subheadline'), color: c.secondaryText, textAlign: 'center' },
  dots: {
    height: 40,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { height: 8, borderRadius: 4 },
  dotOn: { width: 22, backgroundColor: '#1C1C1E' },
  dotOff: { width: 8, backgroundColor: '#C7C7CC' },
});
