// A code as a row in the split view's lists (DESIGN.md, "Scan" › Split view): its thumbnail, name
// and `<format> · <type>`, then the time it was used or how often it was read.
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { StoredCodeImage, type StoredCodeImageProps } from '@/render';
import { radii, rowPressFeedback, spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const THUMB = 46;
const GAP = 12;
const NO_QUIET_ZONE = { quietZone: false } as const;

/** Where the hairlines between these rows start (GroupedSection). */
export const CODE_ROW_INSET = spacing.rowPadding + THUMB + GAP;

export const CodeRow = memo(function CodeRow({
  code,
  name,
  secondary,
  trailing,
  trailingLabel,
  onPress,
}: {
  code: StoredCodeImageProps['code'];
  name: string;
  secondary: string;
  trailing: string;
  /** For screen readers, where the text needs saying differently ("×3"). */
  trailingLabel?: string;
  onPress?(): void;
}) {
  const { colors, scheme } = useTheme();
  const press = rowPressFeedback(colors);
  const content = (
    <>
      <View
        style={[
          styles.thumb,
          {
            backgroundColor: colors.codeTile,
            borderColor: scheme === 'dark' ? 'transparent' : colors.separator,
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
        <Txt numberOfLines={1}>{name}</Txt>
        <Txt numberOfLines={1} variant="footnote" color={colors.secondaryText}>
          {secondary}
        </Txt>
      </View>
      <Txt
        variant="footnote"
        color={colors.secondaryText}
        accessibilityLabel={onPress ? undefined : trailingLabel}
      >
        {trailing}
      </Txt>
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${secondary}`}
      onPress={onPress}
      {...press.ripple}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: press.pressedFill }]}
    >
      {content}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    minHeight: 62,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 8,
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
});
