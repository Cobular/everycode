// Outlines over the camera: a rounded outline around every code in frame with a
// `<format> · <type>` chip above it, or a number when several codes are listed on the card.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { accent } from '@/ui/theme';

import { boundsOf, type Corners, expandCorners, toSvgPoints } from '../geometry';

export interface OutlineItem {
  key: string;
  corners: Corners;
  /** `<format> · <type>`. */
  label: string;
  /** Shown instead of the chip when several codes are listed. */
  number: number | null;
  selected: boolean;
}

const MARGIN = 10;

export function Outlines({ items }: { items: readonly OutlineItem[] }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg style={StyleSheet.absoluteFill}>
        {items.map((item) => {
          const points = toSvgPoints(expandCorners(item.corners, MARGIN));
          const stroke = item.number === null || item.selected ? accent : '#FFFFFF';
          return [
            <Polygon
              key={`${item.key}-halo`}
              points={points}
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={9}
              strokeLinejoin="round"
            />,
            <Polygon
              key={item.key}
              points={points}
              fill="none"
              stroke={stroke}
              strokeWidth={3}
              strokeLinejoin="round"
            />,
          ];
        })}
      </Svg>
      {items.map((item) => {
        const box = boundsOf(expandCorners(item.corners, MARGIN));
        if (item.number !== null) {
          return (
            <View
              key={item.key}
              style={[
                styles.badge,
                {
                  left: box.x - 12,
                  top: box.y - 12,
                  backgroundColor: item.selected ? accent : '#FFFFFF',
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: item.selected ? '#FFFFFF' : '#000000' }]}>
                {item.number}
              </Text>
            </View>
          );
        }
        return (
          <View
            key={item.key}
            style={[styles.chipRow, { left: box.x - 100, width: box.width + 200, top: box.y - 34 }]}
          >
            <View style={styles.chip}>
              <Text numberOfLines={1} style={styles.chipText}>
                {item.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { position: 'absolute', alignItems: 'center' },
  chip: {
    backgroundColor: accent,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  chipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  badge: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 13, fontWeight: '700' },
});
