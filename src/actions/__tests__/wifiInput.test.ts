import { parseWifi } from '@/core/parsers/wifi';

import { wifiJoinInput } from '../wifiInput';

const input = (text: string) => {
  const parsed = parseWifi(text);
  if (!parsed) throw new Error(`not a Wi-Fi payload: ${text}`);
  return wifiJoinInput(parsed.data);
};

describe('wifiJoinInput', () => {
  it('maps a WPA network', () => {
    expect(input('WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;')).toEqual({
      ssid: 'Hollow Oak Guest',
      password: 'sourdough-starter',
      security: 'WPA',
      hidden: false,
      wpa3: false,
    });
  });

  it('unescapes \\; \\: \\, \\\\ and quotes in the name and password', () => {
    expect(input('WIFI:S:Caf\\;e \\"Bean\\";T:WPA;P:pa\\;ss\\:wo\\,rd\\\\1;;')).toMatchObject({
      ssid: 'Caf;e "Bean"',
      password: 'pa;ss:wo,rd\\1',
    });
    expect(input('WIFI:S:"12345678";T:WPA;P:"87654321";;')).toMatchObject({
      ssid: '12345678',
      password: '87654321',
    });
  });

  it('keeps the hidden flag', () => {
    expect(input('WIFI:T:WPA;S:Lab 4 (hidden);P:correct horse battery staple;H:true;;')).toEqual({
      ssid: 'Lab 4 (hidden)',
      password: 'correct horse battery staple',
      security: 'WPA',
      hidden: true,
      wpa3: false,
    });
  });

  it('maps WEP keys', () => {
    expect(input('WIFI:T:WEP;S:OldRouter;P:A1B2C3D4E5;;')).toEqual({
      ssid: 'OldRouter',
      password: 'A1B2C3D4E5',
      security: 'WEP',
      hidden: false,
    });
  });

  it('maps open networks and drops a stray password', () => {
    expect(input('WIFI:T:nopass;S:Airport Free WiFi;;')).toEqual({
      ssid: 'Airport Free WiFi',
      security: 'nopass',
      hidden: false,
    });
    expect(input('WIFI:S:Library;T:nopass;P:;H:true;;')).toEqual({
      ssid: 'Library',
      security: 'nopass',
      hidden: true,
    });
  });

  it('maps WPA2 to WPA and WPA3 (T:SAE, with R:) to WPA3-only', () => {
    expect(input('WIFI:T:WPA2;S:Office-5G;P:Qu4rterly-Rev1ew;;')).toMatchObject({
      security: 'WPA',
      wpa3: false,
    });
    expect(input('WIFI:T:SAE;S:Home-6E;P:s3cure-wpa3-pass;R:1;;')).toEqual({
      ssid: 'Home-6E',
      password: 's3cure-wpa3-pass',
      security: 'WPA',
      hidden: false,
      wpa3: true,
    });
  });

  it('treats a password without T: as WPA', () => {
    expect(input('WIFI:S:Corner Cafe;P:latte1234;;')).toMatchObject({
      security: 'WPA',
      password: 'latte1234',
    });
  });

  it('cannot join Enterprise networks, or WPA/WEP without a password', () => {
    expect(
      input('WIFI:T:WPA2-EAP;S:eduroam;E:PEAP;PH2:MSCHAPV2;I:jdoe@uni.example;P:hunter22;;')
    ).toBeNull();
    expect(input('WIFI:T:WPA;S:Broken;;')).toBeNull();
    expect(input('WIFI:T:WEP;S:Broken;P:;;')).toBeNull();
    expect(input('WIFI:T:WPA;S:;P:password1;;')).toBeNull();
    expect(input('WIFI:T:WAPI;S:Campus;P:password1;;')).toBeNull();
  });
});
