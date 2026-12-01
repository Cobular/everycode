// Browsers can't join a Wi-Fi network.
import type { WifiJoinInput, WifiJoinResult } from './src/types';

export {
  toWifiJoinError,
  WifiJoinError,
  type WifiJoinErrorCode,
  type WifiJoinInput,
  type WifiJoinResult,
} from './src/types';

export async function joinWifi(_input: WifiJoinInput): Promise<WifiJoinResult> {
  return 'unsupported';
}
