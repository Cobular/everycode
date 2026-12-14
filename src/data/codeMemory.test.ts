import { scannedCodeFields, type Code } from '@/core';
import { WIFI_SCAN } from '@/core/test-fixtures';

import { forgetCode, recallCode, rememberCodes, sameCode } from './codeMemory';

const NOW = new Date(2026, 11, 13, 9, 30);

function wifi(id: string): Code {
  return {
    id,
    kind: 'scanned',
    ...scannedCodeFields(WIFI_SCAN, NOW),
    name: null,
    notes: '',
    starred: false,
    renderOptions: null,
    copiedFromId: null,
    identity: `qr:${id}`,
    scanCount: 1,
    lastScannedAt: NOW.getTime(),
    lastUsedAt: NOW.getTime(),
    createdAt: NOW.getTime(),
    updatedAt: NOW.getTime(),
  };
}

describe('codeMemory', () => {
  it('hands back a listed code until it is forgotten', () => {
    const code = wifi('wifi-1');
    rememberCodes([code]);
    expect(recallCode('wifi-1')).toBe(code);
    forgetCode('wifi-1');
    expect(recallCode('wifi-1')).toBeUndefined();
  });

  it('keeps only the most recent few hundred', () => {
    rememberCodes(Array.from({ length: 600 }, (_, i) => wifi(`bulk-${i}`)));
    expect(recallCode('bulk-0')).toBeUndefined();
    expect(recallCode('bulk-599')).toBeDefined();
  });

  it('tells a reload that changed nothing from one that did', () => {
    const code = wifi('wifi-2');
    expect(sameCode(code, { ...code })).toBe(true);
    expect(sameCode(code, { ...code, starred: true })).toBe(false);
    expect(sameCode(code, { ...code, name: 'Café Wi-Fi' })).toBe(false);
    expect(sameCode(code, { ...code, scanCount: 2, lastUsedAt: NOW.getTime() + 60_000 })).toBe(
      false
    );
  });
});
