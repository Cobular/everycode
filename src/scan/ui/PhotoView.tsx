// The photo being scanned (DESIGN.md, "Scan" › From a photo): shown whole in the camera's
// place, between the top bar and the card. Scan draws the outlines over it.
import { Image, type LayoutRectangle, StyleSheet, View } from 'react-native';

export interface PhotoViewProps {
  uri: string;
  /** Room kept clear above the photo (the top bar) and below it (the card or tray). */
  top: number;
  bottom: number;
  /** The rectangle the photo is fitted into, in Scan's coordinates. */
  onFrame(frame: LayoutRectangle): void;
}

export function PhotoView({ uri, top, bottom, onFrame }: PhotoViewProps) {
  return (
    <View style={styles.backdrop}>
      <View style={[styles.frame, { top, bottom }]} onLayout={(e) => onFrame(e.nativeEvent.layout)}>
        <Image
          source={{ uri }}
          resizeMode="contain"
          style={StyleSheet.absoluteFill}
          accessibilityIgnoresInvertColors
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: '#000000' },
  frame: { position: 'absolute', left: 16, right: 16 },
});
