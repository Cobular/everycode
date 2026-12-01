import { toWifiJoinError, WifiJoinError } from '../types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../app.plugin.js') as {
  addHotspotEntitlement: (e: Record<string, unknown>) => Record<string, unknown>;
  HOTSPOT_ENTITLEMENT: string;
  ANDROID_PERMISSIONS: string[];
};

describe('Wi-Fi config plugin', () => {
  it('adds the Hotspot Configuration entitlement and keeps the others', () => {
    expect(plugin.addHotspotEntitlement({ 'aps-environment': 'development' })).toEqual({
      'aps-environment': 'development',
      'com.apple.developer.networking.HotspotConfiguration': true,
    });
    expect(plugin.HOTSPOT_ENTITLEMENT).toBe('com.apple.developer.networking.HotspotConfiguration');
  });

  it('asks for no location or Wi-Fi state permissions on Android', () => {
    expect(plugin.ANDROID_PERMISSIONS).toEqual(['android.permission.CHANGE_WIFI_STATE']);
  });
});

describe('toWifiJoinError', () => {
  it('maps native codes', () => {
    const invalid = toWifiJoinError({ code: 'ERR_WIFI_INVALID', message: 'bad passphrase' });
    expect(invalid).toBeInstanceOf(WifiJoinError);
    expect(invalid.code).toBe('invalid');
    expect(invalid.message).toBe('bad passphrase');
    expect(toWifiJoinError({ code: 'ERR_WIFI_BUSY', message: 'pending' }).code).toBe('busy');
    expect(toWifiJoinError(new Error('boom')).code).toBe('failed');
  });
});
