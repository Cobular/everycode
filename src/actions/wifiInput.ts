// Maps a parsed Wi-Fi code to what the Wi-Fi module needs. Pure, so it is tested without the
// native module.
import type { WifiJoinInput } from '../../modules/wifi/src/types';
import type { WifiData } from '@/core/parsers/wifi';

/**
 * The join request for a parsed network, or null when the app can't join it (an empty name,
 * WPA or WEP without a password, WPA2 Enterprise, or a security type it doesn't know).
 */
export function wifiJoinInput(data: WifiData): WifiJoinInput | null {
  if (data.ssid === '') return null;
  const hidden = data.hidden;
  switch (data.security) {
    case 'nopass':
      return { ssid: data.ssid, security: 'nopass', hidden };
    case 'WPA':
    case 'WPA2':
    case 'WPA3':
      if (data.password === '') return null;
      return {
        ssid: data.ssid,
        password: data.password,
        security: 'WPA',
        hidden,
        wpa3: data.security === 'WPA3',
      };
    case 'WEP':
      if (data.password === '') return null;
      return { ssid: data.ssid, password: data.password, security: 'WEP', hidden };
    default:
      return null;
  }
}
