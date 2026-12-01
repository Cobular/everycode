// Small controls shared by Create, the Editor and the Format picker: section headers, cards,
// segmented switches, choice chips, pills and the top-bar capsules (DESIGN.md, "Visual system").
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { glass, radii, spacing, typography, useTheme } from '@/ui/theme';

export function SectionHeader({ title, first = false }: { title: string; first?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[
        typography.sectionHeader,
        styles.sectionHeader,
        first && { paddingTop: 18 },
        { color: colors.secondaryText },
      ]}
    >
      {title}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[styles.card, { backgroundColor: colors.card }, style]}>{children}</View>;
}

export function Separator({ inset = 16 }: { inset?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.separator, { marginLeft: inset, backgroundColor: colors.separator }]} />
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
}

/** A segmented switch (iOS style). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  track,
  fontSize = 13,
}: {
  options: readonly Choice<T>[];
  value: T | null;
  onChange(value: T): void;
  accessibilityLabel: string;
  /** Track colour; defaults to the control fill. */
  track?: string;
  fontSize?: number;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segments, { backgroundColor: track ?? colors.controlFill }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segment,
              on && { backgroundColor: colors.selectedSegment },
              on && scheme === 'light' && styles.segmentShadow,
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                fontSize,
                fontWeight: on ? '600' : '500',
                color: on ? colors.text : colors.value,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Many choices (sizes, error-correction levels past five): a scrolling row of capsules. */
export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly Choice<T>[];
  value: T | null;
  onChange(value: T): void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={styles.chips}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.chip, { backgroundColor: on ? colors.accent : colors.controlFill }]}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: on ? '600' : '500',
                color: on ? colors.onAccent : colors.value,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A preview pill: "QR Code", "v4 · 33×33", "EC M". */
export function Pill({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.pill, { backgroundColor: colors.controlFill, color: colors.value }]}>
      {label}
    </Text>
  );
}

/** SCAN and CREATE on the Format picker's rows. */
export function AbilityPills({ scan, create }: { scan: boolean; create: boolean }) {
  const { colors } = useTheme();
  return (
    <>
      {scan ? (
        <Text
          style={[styles.ability, { color: colors.accentText, backgroundColor: colors.accentTint }]}
        >
          SCAN
        </Text>
      ) : null}
      {create ? (
        <Text
          style={[styles.ability, { color: colors.value, backgroundColor: colors.controlFill }]}
        >
          CREATE
        </Text>
      ) : null}
    </>
  );
}

/** A 36 pt top-bar capsule: plain (Cancel) or filled with the accent (Save). */
export function BarButton({
  label,
  onPress,
  filled = false,
  disabled = false,
  icon,
}: {
  label: string;
  onPress(): void;
  filled?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.barButton,
        filled
          ? { backgroundColor: colors.accent }
          : scheme === 'light'
            ? styles.barButtonLight
            : { backgroundColor: colors.controlFill },
        icon ? { paddingLeft: 8 } : null,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}
    >
      {icon}
      <Text
        style={{
          fontSize: 15,
          fontWeight: filled ? '600' : '500',
          color: filled ? colors.onAccent : colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A capsule action under the Editor's form (Share, Print, Save as copy). */
export function CapsuleButton({
  children,
  onPress,
  disabled = false,
  accent = false,
  accessibilityLabel,
  style,
}: {
  children: ReactNode;
  onPress?(): void;
  disabled?: boolean;
  accent?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const content =
    typeof children === 'string' ? (
      <Text
        style={[styles.capsuleText, { color: accent ? colors.accentText : colors.text }]}
        numberOfLines={1}
      >
        {children}
      </Text>
    ) : (
      children
    );
  if (!onPress) {
    return (
      <View
        style={[
          styles.capsule,
          { backgroundColor: colors.card },
          disabled && styles.disabled,
          style,
        ]}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.capsule,
        { backgroundColor: pressed ? colors.controlFill : colors.card },
        disabled && styles.disabled,
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

/** Reveal / hide for secrets (SF Symbols on iOS; an outline eye elsewhere). */
export function EyeIcon({
  open,
  color,
  size = 20,
}: {
  open: boolean;
  color: string;
  size?: number;
}) {
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name={open ? 'eye.slash' : 'eye'}
        size={size}
        tintColor={color}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <Circle cx={12} cy={12} r={3} />
      {open ? <Path d="M4 4l16 16" /> : null}
    </Svg>
  );
}

/** A chevron pointing left, for back capsules. */
export function BackChevron({ color }: { color: string }) {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M15 5l-7 7 7 7" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    paddingHorizontal: spacing.sectionHeaderInset,
    paddingTop: 20,
    paddingBottom: 7,
  },
  card: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
  },
  separator: { height: StyleSheet.hairlineWidth },
  segments: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 2 },
  segment: {
    flex: 1,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentShadow: { boxShadow: '0 1px 4px rgba(0,0,0,0.12)' },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    fontSize: 12,
    fontWeight: '600',
    borderRadius: radii.capsule,
    paddingHorizontal: 9,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  ability: {
    fontSize: 11,
    fontWeight: '700',
    borderRadius: radii.capsule,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  barButton: {
    height: glass.topBarButton,
    paddingHorizontal: 14,
    borderRadius: radii.capsule,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  barButtonLight: {
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.06)',
    boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
  },
  capsule: {
    flex: 1,
    height: 46,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  capsuleText: { fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
