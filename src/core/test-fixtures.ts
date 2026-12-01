/**
 * Real reader output for tests: each ScanResult is what zxing-wasm 3.1 returned for a symbol
 * drawn by bwip-js (text mode Plain), trimmed to the fields the core uses.
 */
import { latin1Encode, utf8Encode } from './bytes';
import type { ScanResult } from './scan-result';

const QUAD: ScanResult['position'] = [
  { x: 30, y: 30 },
  { x: 129, y: 30 },
  { x: 129, y: 129 },
  { x: 30, y: 129 },
];

export function scanResult(
  partial: Partial<ScanResult> & { text: string; format: string }
): ScanResult {
  const bytes = partial.bytes ?? utf8Encode(partial.text);
  return {
    symbology: partial.format,
    bytes,
    bytesECI: bytes,
    contentType: 'Text',
    hasECI: false,
    ecLevel: '',
    version: '',
    symbologyIdentifier: '',
    sequence: null,
    isMirrored: false,
    isInverted: false,
    position: QUAD,
    orientation: 0,
    extra: {},
    ...partial,
  };
}

export const WIFI_SCAN = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;',
  ecLevel: 'M',
  version: '4',
  symbologyIdentifier: ']Q1',
  extra: { DataMask: 5, Version: '4', ECLevel: 'M' },
});

export const UPCA_AS_EAN13_SCAN = scanResult({
  format: 'EAN13',
  symbology: 'EANUPC',
  text: '0036000291452',
  symbologyIdentifier: ']E0',
});

export const GS1_128_SCAN = scanResult({
  format: 'Code128',
  symbology: 'Code128',
  text: '0109521234543213310300012310ABC123',
  contentType: 'GS1',
  symbologyIdentifier: ']C1',
});

export const BINARY_SCAN = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'ÿþ\u0000\u0001helloÈ',
  bytes: latin1Encode('ÿþ\u0000\u0001helloÈ'),
  contentType: 'Binary',
  symbologyIdentifier: ']Q1',
});

/** A QR with ECI 26 (UTF-8): zxing's bytesECI carries the designator as "\000026". */
export const ECI_SCAN = scanResult({
  format: 'QRCode',
  text: 'Grüße',
  bytesECI: Uint8Array.from([...latin1Encode('\\000026'), ...utf8Encode('Grüße')]),
  hasECI: true,
  symbologyIdentifier: ']Q2',
});
