// Joins a Wi-Fi network: NEHotspotConfiguration on iOS, the add-network sheet or a network
// suggestion on Android. The web build uses index.web.ts.
import { type NativeModule, requireOptionalNativeModule } from 'expo';

import { toWifiJoinError, type WifiJoinInput, type WifiJoinResult } from './src/types';

export {
  toWifiJoinError,
  WifiJoinError,
  type WifiJoinErrorCode,
  type WifiJoinInput,
  type WifiJoinResult,
} from './src/types';

declare class WifiNativeModule extends NativeModule {
  joinWifi(input: Required<WifiJoinInput>): Promise<WifiJoinResult>;
}

// Optional, so a build without the module (an older dev client) falls back instead of crashing.
const Wifi = requireOptionalNativeModule<WifiNativeModule>('EverycodeWifi');

/** Joins the network, or resolves 'unsupported'. Rejects with a WifiJoinError. */
export async function joinWifi(input: WifiJoinInput): Promise<WifiJoinResult> {
  if (!Wifi) return 'unsupported';
  try {
    return await Wifi.joinWifi({
      ssid: input.ssid,
      password: input.password ?? '',
      security: input.security,
      hidden: input.hidden ?? false,
      wpa3: input.wpa3 ?? false,
    });
  } catch (error) {
    throw toWifiJoinError(error);
  }
}
