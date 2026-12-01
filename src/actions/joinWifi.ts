// Join for Wi-Fi codes. Where the system can't join (web, Android 9 and older, WEP on Android,
// WPA2 Enterprise) or the join fails, the password is copied and, on Android, Wi-Fi settings
// open.
import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

import { joinWifi, type WifiJoinResult } from '../../modules/wifi';
import { parseWifi } from '@/core/parsers/wifi';

import type { ActionResult } from './types';
import { wifiJoinInput } from './wifiInput';

async function copyPasswordAndOpenSettings(password: string): Promise<ActionResult> {
  if (password) await Clipboard.setStringAsync(password);
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.WIFI_SETTINGS');
    } catch {
      // The copied password is still useful.
    }
  }
  return { kind: 'done', ...(password ? { notice: 'Password copied' } : {}) };
}

/** Joins the network in a `WIFI:` payload. */
export async function joinWifiNetwork(text: string): Promise<ActionResult> {
  const parsed = parseWifi(text);
  if (!parsed) return { kind: 'unsupported' };
  const input = wifiJoinInput(parsed.data);
  let result: WifiJoinResult | 'failed' = 'unsupported';
  if (input) {
    try {
      result = await joinWifi(input);
    } catch {
      result = 'failed';
    }
  }
  switch (result) {
    case 'joined':
      return { kind: 'done', notice: 'Joined' };
    case 'saved':
      return { kind: 'done', notice: 'Network saved' };
    case 'cancelled':
      return { kind: 'cancelled' };
    default:
      return copyPasswordAndOpenSettings(parsed.data.password);
  }
}
