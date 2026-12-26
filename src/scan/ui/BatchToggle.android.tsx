// Scan's Batch toggle on Android: as Material's toggle chips, it fills and shows a check while it
// is on, instead of holding a small switch. White over the camera, whatever the theme.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassSurface } from '@/ui/GlassButton';
import { Icon } from '@/ui/Icon';
import { font, glass } from '@/ui/theme';

const ON_TEXT = '#1B1B1F';

export function BatchToggle({ on, onPress }: { on: boolean; onPress(): void }) {
  const color = on ? ON_TEXT : '#FFFFFF';
  const button = (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Batch"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      hitSlop={(48 - glass.topBarButton) / 2}
      android_ripple={{ color: on ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.2)' }}
      style={styles.press}
    >
      <Icon name={on ? 'checkmark' : 'stack'} size={18} color={color} />
      <Text style={[styles.text, { color }]}>Batch</Text>
    </Pressable>
  );
  return on ? (
    <View style={[styles.capsule, styles.on]}>{button}</View>
  ) : (
    <GlassSurface style={styles.capsule}>{button}</GlassSurface>
  );
}

const styles = StyleSheet.create({
  capsule: { height: glass.topBarButton, borderRadius: glass.topBarButton / 2 },
  on: { backgroundColor: '#FFFFFF', overflow: 'hidden' },
  press: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 16,
  },
  text: font('subheadline', 'emphasized'),
});
