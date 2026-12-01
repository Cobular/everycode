// Detail 4 and 5 (DESIGN.md): the raw text with the parser's fields highlighted and hidden
// characters made visible, and the bytes as hex, Base64 or binary.
import { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextStyle,
  View,
} from 'react-native';

import {
  binaryBytesPerRow,
  binaryRows,
  HEX_GAP,
  hexDump,
  highlightSegments,
  type Span,
  toBase64,
} from '@/core';
import { SegmentedControl } from '@/ui/grouped';
import { monoFontFamily, radii, spacing, typography, useTheme } from '@/ui/theme';

const breakAll = Platform.select<TextStyle>({
  web: { wordBreak: 'break-all' } as TextStyle,
  default: {},
});

function SectionHeader({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[typography.sectionHeader, styles.header, { color: colors.secondaryText }]}
    >
      {title}
    </Text>
  );
}

export function TextSection({
  text,
  spans,
  revealed,
  onCopy,
}: {
  text: string;
  spans: readonly Span[];
  /** Secrets (passwords) are masked until revealed. */
  revealed: boolean;
  onCopy(): void;
}) {
  const { colors } = useTheme();
  const segments = highlightSegments(text, spans);
  const length = [...text].length;
  return (
    <View>
      <SectionHeader title={`Text · ${length} ${length === 1 ? 'character' : 'characters'}`} />
      <View style={[styles.card, styles.padded, { backgroundColor: colors.card }]}>
        <Text selectable style={[styles.raw, breakAll, { color: colors.text }]}>
          {segments.map((s, i) => {
            const shown =
              s.secret && !revealed && !s.control ? '•'.repeat([...s.text].length) : s.text;
            if (s.control) {
              return (
                <Text
                  key={i}
                  style={{ color: colors.secondaryText, backgroundColor: colors.controlFill }}
                >
                  {shown}
                </Text>
              );
            }
            const style: TextStyle =
              s.role === 'key'
                ? { color: colors.accentText, fontWeight: '700' }
                : s.role === 'punct'
                  ? { color: colors.secondaryText }
                  : { color: colors.text };
            return (
              <Text key={i} style={style}>
                {shown}
              </Text>
            );
          })}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onCopy}
          hitSlop={6}
          style={({ pressed }) => [styles.copy, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.copyText, { color: colors.accentText }]}>Copy text</Text>
        </Pressable>
      </View>
    </View>
  );
}

type BytesMode = 'hex' | 'base64' | 'binary';

const MODES = [
  { value: 'hex', label: 'Hex' },
  { value: 'base64', label: 'Base64' },
  { value: 'binary', label: 'Binary' },
] as const;

const MONO_SIZE = 12.5;

export function BytesSection({ bytes }: { bytes: Uint8Array }) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<BytesMode>('hex');
  const [width, setWidth] = useState(0);
  const [charWidth, setCharWidth] = useState(0);
  const ready = width > 0 && charWidth > 0;
  const mono: TextStyle = { fontFamily: monoFontFamily, fontSize: MONO_SIZE, lineHeight: 18 };

  return (
    <View>
      <SectionHeader title={`Bytes · ${bytes.length}`} />
      <View style={[styles.card, styles.bytesCard, { backgroundColor: colors.card }]}>
        <SegmentedControl<BytesMode>
          options={MODES}
          value={mode}
          onChange={setMode}
          accessibilityLabel="Show bytes as"
          compact
        />
        {/* Measures one monospace character, so rows can be laid out to the card's width. */}
        <Text
          style={[mono, styles.measure]}
          onLayout={(e) => setCharWidth(e.nativeEvent.layout.width / 20)}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          00000000000000000000
        </Text>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {!ready ? null : mode === 'hex' ? (
            <HexBlock bytes={bytes} width={width} charWidth={charWidth} mono={mono} />
          ) : mode === 'base64' ? (
            <Text selectable style={[mono, breakAll, { color: colors.text }]}>
              {toBase64(bytes)}
            </Text>
          ) : (
            <View style={styles.rows}>
              {binaryRows(
                bytes,
                binaryBytesPerRow(Math.floor(width / charWidth), bytes.length)
              ).map((r) => (
                <Text key={r.offset} selectable style={[mono, { color: colors.text }]}>
                  <Text style={{ color: colors.secondaryText }}>{r.offset}</Text>
                  {' '.repeat(HEX_GAP)}
                  {r.bits}
                </Text>
              ))}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function HexBlock({
  bytes,
  width,
  charWidth,
  mono,
}: {
  bytes: Uint8Array;
  width: number;
  charWidth: number;
  mono: TextStyle;
}) {
  const { colors } = useTheme();
  const dump = hexDump(bytes, width, charWidth);
  const gap = HEX_GAP * charWidth;
  const rows = (
    <View style={styles.rows}>
      {dump.rows.map((r) => (
        <View key={r.offset} style={styles.hexRow}>
          <Text style={[mono, { color: colors.secondaryText, marginRight: gap }]}>{r.offset}</Text>
          <Text selectable style={[mono, { color: colors.text }]}>
            {r.hex}
          </Text>
          {/* The gap stretches, so the ASCII column sits against the right edge. */}
          <View style={{ flexGrow: dump.scroll ? 0 : 1, minWidth: gap }} />
          <Text
            selectable
            style={[mono, { color: colors.accentText, width: dump.perRow * charWidth + 1 }]}
          >
            {r.ascii}
          </Text>
        </View>
      ))}
    </View>
  );
  if (!dump.scroll) return rows;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      {rows}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 20, paddingBottom: 7 },
  card: { marginHorizontal: spacing.screenMargin, borderRadius: radii.groupedCard },
  padded: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  raw: { fontFamily: monoFontFamily, fontSize: 13.5, lineHeight: 21 },
  copy: { alignSelf: 'flex-end', paddingVertical: 4 },
  copyText: { fontSize: 15, fontWeight: '600' },
  bytesCard: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 12 },
  measure: { position: 'absolute', opacity: 0, left: 0, top: 0 },
  rows: { gap: 3 },
  hexRow: { flexDirection: 'row' },
});
