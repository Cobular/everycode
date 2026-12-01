// Library's empty state (DESIGN.md, "Library"): the icon in grey, "No codes yet", "Codes you
// scan or create land here.", then Scan a code, Create one, and Import a backup.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/ui/theme';

/** The "Four kinds" mark, drawn in one colour. */
function FourKindsMark({ color, size }: { color: string; size: number }) {
  const bars: [number, number][] = [
    [54, 4],
    [61.5, 2],
    [67, 4],
    [74.5, 2],
    [80, 2],
  ];
  const dots: [number, number][] = [
    [21.5, 57.5],
    [35.5, 57.5],
    [28.5, 64.5],
    [42.5, 64.5],
    [21.5, 71.5],
    [35.5, 71.5],
    [28.5, 78.5],
    [42.5, 78.5],
  ];
  const stacked: [number, number[][]][] = [
    [
      54,
      [
        [54, 4],
        [60, 6],
        [68, 2],
        [72, 5],
        [79, 3],
      ],
    ],
    [
      61.5,
      [
        [54, 4],
        [60, 2],
        [64, 7],
        [73, 2],
        [77, 5],
      ],
    ],
    [
      69,
      [
        [54, 4],
        [60, 4],
        [66, 3],
        [71, 6],
        [79, 3],
      ],
    ],
    [
      76.5,
      [
        [54, 4],
        [60, 2],
        [64, 3],
        [69, 8],
        [79, 3],
      ],
    ],
  ];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill={color}>
      <Path
        fillRule="evenodd"
        d="M22 18h20a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4zM23.5 23.5v17h17v-17zM29.5 28h5a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-5a1.5 1.5 0 0 1-1.5-1.5v-5a1.5 1.5 0 0 1 1.5-1.5z"
      />
      {bars.map(([x, w]) => (
        <Rect key={x} x={x} y={18} width={w} height={28} rx={1} />
      ))}
      {dots.map(([cx, cy]) => (
        <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3} />
      ))}
      {stacked.map(([y, row]) =>
        row.map(([x, w]) => <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={5.5} rx={0.8} />)
      )}
    </Svg>
  );
}

export function EmptyLibrary({
  onScan,
  onCreate,
  onImport,
}: {
  onScan(): void;
  onCreate(): void;
  onImport(): void;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  return (
    <View style={styles.wrap}>
      <View
        style={[styles.tile, { backgroundColor: dark ? '#2C2C2E' : '#E3E3E8' }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <FourKindsMark size={88} color={dark ? '#636366' : '#AEAEB2'} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        No codes yet
      </Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>
        Codes you scan or create land here.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onScan}
        style={({ pressed }) => [
          styles.button,
          styles.first,
          { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>Scan a code</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onCreate}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.card, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: colors.text }]}>Create one</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onImport}
        style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={[styles.linkText, { color: colors.accentText }]}>Import a backup</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    paddingBottom: 120,
    gap: 14,
  },
  tile: { width: 88, height: 88, borderRadius: 22, overflow: 'hidden' },
  title: { marginTop: 6, fontSize: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: {
    alignSelf: 'stretch',
    maxWidth: 400,
    height: 50,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  first: { marginTop: 10 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  link: { padding: 8 },
  linkText: { fontSize: 15, fontWeight: '600' },
});
