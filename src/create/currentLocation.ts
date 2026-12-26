// Where the device is, from the OS (expo-location on iOS and Android). Web: currentLocation.web.ts.
import {
  Accuracy,
  getCurrentPositionAsync,
  getForegroundPermissionsAsync,
  hasServicesEnabledAsync,
  requestForegroundPermissionsAsync,
} from 'expo-location';

import type { PickerAccess } from './usePicker';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export const CAN_LOCATE = true;

export const locationAccess: PickerAccess = {
  async status() {
    const { granted, status, canAskAgain } = await getForegroundPermissionsAsync();
    if (granted) return 'granted';
    // Android also calls it denied once "Only this time" has run out, when it can ask again.
    return status === 'denied' && !canAskAgain ? 'off' : 'ask';
  },
};

/**
 * Asks for access if it has to. Precise or approximate, as the person allowed. Rejects when the
 * position can't be found. Null when they closed the question without answering it.
 */
export async function currentLocation(): Promise<Coordinates | 'denied' | null> {
  const { granted } = await requestForegroundPermissionsAsync();
  if (!granted) return 'denied';
  const { coords } = await getCurrentPositionAsync({
    accuracy: Accuracy.High,
    // Android's own question when the phone's location is switched off. By default it also comes up
    // to turn on Google's Location Accuracy, which GPS does without.
    mayShowUserSettingsDialog: !(await hasServicesEnabledAsync()),
  });
  return coords;
}
