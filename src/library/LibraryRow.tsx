// One Library row (DESIGN.md, "Library"): a white thumbnail tile with the code, the name and
// `<format> · <type>`, the time, and a star or a plain repeat counter. Swipe left to delete, right
// to star; long-press for Show code.
import { memo, useRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { type Code, codeSecondaryLine, displayName, rowTimeLabel } from '@/core';
import { ACCESSIBILITY_TEXT } from '@/create/textSize';
import { StoredCodeImage } from '@/render';
import { Icon, type IconName } from '@/ui/Icon';
import { groupedList, radii, rowPressFeedback, spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const THUMB = 46;
const ACTION_WIDTH = 78;
const ACTIVE_SECONDARY = 'rgba(255,255,255,0.85)';
const NO_QUIET_ZONE = { quietZone: false } as const;

/** A swipe action, hidden until the row moves so its colour never shows at the card's corners. */
function SwipeAction({
  progress,
  label,
  icon,
  color,
  onPress,
}: {
  progress: SharedValue<number>;
  label: string;
  icon: IconName;
  color: string;
  onPress(): void;
}) {
  const visible = useAnimatedStyle(() => ({ opacity: progress.value > 0.01 ? 1 : 0 }));
  return (
    <Animated.View style={[styles.action, { backgroundColor: color }, visible]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.actionButton}
      >
        <Icon name={icon} size={22} color="#FFFFFF" />
      </Pressable>
    </Animated.View>
  );
}

export interface LibraryRowProps {
  code: Code;
  now: Date;
  first: boolean;
  last: boolean;
  selecting: boolean;
  selected: boolean;
  /** Wide layout: this code is open in the detail pane. */
  active?: boolean;
  onOpen(code: Code): void;
  onShow(code: Code): void;
  onToggleSelect(code: Code): void;
  onStar(code: Code): void;
  onDelete(code: Code): void;
}

export const LibraryRow = memo(function LibraryRow({
  code,
  now,
  first,
  last,
  selecting,
  selected,
  active = false,
  onOpen,
  onShow,
  onToggleSelect,
  onStar,
  onDelete,
}: LibraryRowProps) {
  const { colors, scheme } = useTheme();
  // Beside the name, the time would leave it no room at the largest sizes, so it goes under it.
  const stacked = useWindowDimensions().fontScale >= ACCESSIBILITY_TEXT;
  const swipe = useRef<SwipeableMethods>(null);
  const name = displayName(code);
  const background = active ? colors.accent : colors.card;
  const titleColor = active ? colors.onAccent : colors.text;
  const secondaryColor = active ? ACTIVE_SECONDARY : colors.secondaryText;
  const press = rowPressFeedback(colors);
  const top = first ? radii.groupedCard : groupedList.innerRadius;
  const bottom = last ? radii.groupedCard : groupedList.innerRadius;
  const corners = {
    borderTopLeftRadius: top,
    borderTopRightRadius: top,
    borderBottomLeftRadius: bottom,
    borderBottomRightRadius: bottom,
    marginTop: first ? 0 : groupedList.rowGap,
  };

  const action = (kind: 'star' | 'delete', progress: SharedValue<number>) => (
    <SwipeAction
      progress={progress}
      label={kind === 'delete' ? 'Delete' : code.starred ? 'Unstar' : 'Star'}
      icon={kind === 'delete' ? 'trash' : code.starred ? 'star' : 'star-fill'}
      color={kind === 'delete' ? colors.destructive : colors.accent}
      onPress={() => {
        swipe.current?.close();
        if (kind === 'delete') onDelete(code);
        else onStar(code);
      }}
    />
  );

  const meta = (
    <View style={[styles.meta, stacked && styles.metaStacked]}>
      <Txt variant="footnote" color={secondaryColor}>
        {rowTimeLabel(code.lastUsedAt, now)}
      </Txt>
      {code.starred ? (
        <Icon name="star-fill" size={15} color={active ? colors.onAccent : colors.accentText} />
      ) : code.scanCount > 1 ? (
        <Txt
          variant="footnote"
          accessibilityLabel={`Scanned ${code.scanCount} times`}
          color={secondaryColor}
        >
          ×{code.scanCount}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.outer, corners, { backgroundColor: background }]}>
      {!first && !groupedList.segmented && (
        <View style={[styles.separator, { backgroundColor: colors.separator }]} />
      )}
      <ReanimatedSwipeable
        ref={swipe}
        enabled={!selecting}
        friction={1.6}
        leftThreshold={ACTION_WIDTH / 2}
        rightThreshold={ACTION_WIDTH / 2}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={(progress) => action('star', progress)}
        renderRightActions={(progress) => action('delete', progress)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${codeSecondaryLine(code)}`}
          accessibilityState={selecting ? { selected } : active ? { selected: true } : undefined}
          onPress={() => (selecting ? onToggleSelect(code) : onOpen(code))}
          onLongPress={selecting ? undefined : () => onShow(code)}
          delayLongPress={400}
          {...press.ripple}
          style={({ pressed }) => [
            styles.row,
            {
              backgroundColor: pressed && !active ? (press.pressedFill ?? background) : background,
            },
          ]}
        >
          {selecting && (
            <Icon
              name={selected ? 'check' : 'circle'}
              size={24}
              color={selected ? colors.accentText : colors.secondaryText}
            />
          )}
          <View
            style={[
              styles.thumb,
              {
                backgroundColor: colors.codeTile,
                borderColor: scheme === 'dark' ? 'transparent' : '#D9D9DE',
              },
            ]}
          >
            <StoredCodeImage
              code={code}
              options={NO_QUIET_ZONE}
              width={THUMB - 11}
              height={THUMB - 11}
              lazy
              accessibilityLabel=""
            />
          </View>
          <View style={styles.text}>
            <Txt numberOfLines={stacked ? 2 : 1} color={titleColor}>
              {name}
            </Txt>
            <Txt numberOfLines={stacked ? 2 : 1} variant="footnote" color={secondaryColor}>
              {codeSecondaryLine(code)}
            </Txt>
            {stacked ? meta : null}
          </View>
          {stacked ? null : meta}
        </Pressable>
      </ReanimatedSwipeable>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: { marginHorizontal: spacing.screenMargin, overflow: 'hidden' },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.rowPadding + THUMB + 12,
    marginRight: spacing.rowPadding,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 10,
    minHeight: 66,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radii.codeThumbnail,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  meta: { alignItems: 'flex-end', gap: 4 },
  metaStacked: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { width: ACTION_WIDTH },
  actionButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
