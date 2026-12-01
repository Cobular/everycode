// Light haptics for starring and deleting. Web has none (expo-haptics would fall back to
// navigator.vibrate), so it is skipped there.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function hapticSelection(): void {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}

export function hapticWarning(): void {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
