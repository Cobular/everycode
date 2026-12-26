// Scan's Batch toggle, on glass over the camera (Android: BatchToggle.android.tsx).
import { StyleSheet, Text, View } from 'react-native';

import { GlassButton } from '@/ui/GlassButton';
import { Icon } from '@/ui/Icon';
import { font } from '@/ui/theme';

import { CONTROL_SIZE } from './ZoomControl';

export function BatchToggle({ on, onPress }: { on: boolean; onPress(): void }) {
  return (
    <GlassButton
      capsule
      accessibilityLabel="Batch"
      size={CONTROL_SIZE}
      selected={on}
      onPress={onPress}
    >
      <Icon name="stack" size={18} color="#FFFFFF" />
      <Text style={styles.capsuleText}>Batch</Text>
      <View
        style={[styles.miniTrack, { backgroundColor: on ? '#34C759' : 'rgba(255,255,255,0.28)' }]}
      >
        <View style={[styles.miniKnob, { left: on ? 14 : 2 }]} />
      </View>
    </GlassButton>
  );
}

const styles = StyleSheet.create({
  capsuleText: { ...font('subheadline', 'emphasized'), color: '#FFFFFF' },
  miniTrack: { width: 30, height: 18, borderRadius: 9 },
  miniKnob: {
    position: 'absolute',
    top: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
  },
});
