// Outlines over the camera or a photo: a rounded outline around every code with a
// `<format> · <type>` chip above it, or a number when several codes are listed on the card.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { accent, font } from '@/ui/theme';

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
  // Keyed by position too: a photo can hold the same code twice.
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Sized explicitly: on web an absolutely placed <svg> keeps its 300×150 default. */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        {items.map((item, i) => {
          const points = toSvgPoints(expandCorners(item.corners, MARGIN));
          const stroke = item.number === null || item.selected ? accent : '#FFFFFF';
          return [
            <Polygon
              key={`${item.key}-${i}-halo`}
              points={points}
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={9}
              strokeLinejoin="round"
            />,
            <Polygon
              key={`${item.key}-${i}`}
              points={points}
              fill="none"
              stroke={stroke}
              strokeWidth={3}
              strokeLinejoin="round"
            />,
          ];
        })}
      </Svg>
      {items.map((item, i) => {
        const box = boundsOf(expandCorners(item.corners, MARGIN));
        if (item.number !== null) {
          return (
            <View
              key={`${item.key}-${i}`}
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
            key={`${item.key}-${i}`}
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
  chipText: { ...font('caption1', 'emphasized'), color: '#FFFFFF' },
  badge: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: font('footnote', 'bold'),
});
