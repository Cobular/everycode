/** What the native module needs to join a network. */
export interface WifiJoinInput {
  ssid: string;
  /** Required for WPA and WEP; ignored for open networks. */
  password?: string;
  /** WPA covers WPA, WPA2 and WPA3 Personal. */
  security: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
  /** The code asked for WPA3 only (T:SAE). Android then suggests a WPA3 network. */
  wpa3?: boolean;
}

/**
 * - `joined`: iOS has the network and is joining it (it does not report a wrong password).
 * - `saved`: Android saved or suggested the network; it connects when the network is in range.
 * - `cancelled`: the user said no.
 * - `unsupported`: this platform or OS version can't do it (web, Android 9 and older, WEP on
 *   Android); fall back to copying the password.
 */
export type WifiJoinResult = 'joined' | 'saved' | 'cancelled' | 'unsupported';

export type WifiJoinErrorCode = 'invalid' | 'busy' | 'failed';

export class WifiJoinError extends Error {
  readonly code: WifiJoinErrorCode;
  constructor(code: WifiJoinErrorCode, message: string) {
    super(message);
    this.name = 'WifiJoinError';
    this.code = code;
  }
}

const NATIVE_CODES: Record<string, WifiJoinErrorCode> = {
  ERR_WIFI_INVALID: 'invalid',
  ERR_WIFI_BUSY: 'busy',
  ERR_WIFI_FAILED: 'failed',
};

/** Turns a native rejection into a WifiJoinError. */
export function toWifiJoinError(error: unknown): WifiJoinError {
  if (error instanceof WifiJoinError) return error;
  const native = error as { code?: unknown; message?: unknown } | null;
  const code = typeof native?.code === 'string' ? NATIVE_CODES[native.code] : undefined;
  const message = typeof native?.message === 'string' ? native.message : String(error);
  return new WifiJoinError(code ?? 'failed', message);
}
