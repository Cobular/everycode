// The tick while zooming: iOS's selection haptic (a value is changing) and Android's segment tick
// (a point on a slider). Web has none.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function hapticSegment(): void {
  if (Platform.OS === 'web') return;
  const tick =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
      : Haptics.selectionAsync();
  tick.catch(() => {});
}
