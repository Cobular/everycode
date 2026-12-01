import { GS1_128_SCAN, UPCA_AS_EAN13_SCAN, WIFI_SCAN } from '@/core/test-fixtures';

import {
  acceptsResult,
  applySettings,
  DEFAULT_SETTINGS,
  enabledScanFormatCount,
  formatFilterLabel,
  formatFilterSummary,
  parseSettings,
  readerFormats,
  SCANNABLE_FORMATS,
  serializeSettings,
  setAllScanFormats,
  toggleScanFormat,
} from './model';

describe('settings model', () => {
  it('uses the defaults from DESIGN.md', () => {
    expect(parseSettings(null)).toEqual({
      saveEveryScan: true,
      mergeRepeatScans: true,
      hapticTick: true,
      soundOnScan: false,
      openLinksStraightAway: false,
      startInBatchMode: false,
      disabledScanFormats: [],
      addQuietZone: true,
      theme: 'system',
      lockLibrary: false,
    });
  });

  it('round-trips through storage', () => {
    const s = {
      ...DEFAULT_SETTINGS,
      soundOnScan: true,
      theme: 'dark' as const,
      disabledScanFormats: ['maxicode', 'codabar'],
    };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });

  it('keeps valid values and drops broken ones', () => {
    const s = parseSettings(
      JSON.stringify({
        hapticTick: false,
        soundOnScan: 'yes',
        theme: 'sepia',
        disabledScanFormats: ['qr', 'not-a-format', 42, 'qr', 'hibc-codablock-f'],
        somethingElse: true,
      })
    );
    expect(s.hapticTick).toBe(false);
    expect(s.soundOnScan).toBe(false);
    expect(s.theme).toBe('system');
    // Unknown and create-only formats (HIBC Codablock F) are dropped, duplicates merged.
    expect(s.disabledScanFormats).toEqual(['qr']);
    expect(s).not.toHaveProperty('somethingElse');
  });

  it('survives corrupt JSON', () => {
    expect(parseSettings('{"theme":')).toEqual(parseSettings(null));
    expect(parseSettings('[1,2]')).toEqual(parseSettings(null));
  });

  it('applies partial updates', () => {
    const s = applySettings(parseSettings(null), { theme: 'light', lockLibrary: true });
    expect(s.theme).toBe('light');
    expect(s.lockLibrary).toBe(true);
    expect(s.saveEveryScan).toBe(true);
  });
});

describe('formats to look for', () => {
  const all = parseSettings(null);

  it('asks the reader for everything by default', () => {
    expect(readerFormats(all)).toBeUndefined();
    expect(formatFilterLabel(all)).toBe('All formats');
    expect(formatFilterSummary(all)).toBe('All');
    expect(acceptsResult(all, WIFI_SCAN)).toBe(true);
  });

  it('asks only for the zxing formats still on', () => {
    const s = toggleScanFormat(all, 'maxicode', false);
    const formats = readerFormats(s)!;
    expect(formats).toContain('QRCode');
    expect(formats).not.toContain('MaxiCode');
    expect(enabledScanFormatCount(s)).toBe(SCANNABLE_FORMATS.length - 1);
    expect(formatFilterLabel(s)).toBe(`${SCANNABLE_FORMATS.length - 1} formats`);
    expect(formatFilterSummary(s)).toBe(
      `${SCANNABLE_FORMATS.length - 1} of ${SCANNABLE_FORMATS.length}`
    );
  });

  it('filters results by registry format, not just the zxing name', () => {
    // GS1-128 and Code 128 share zxing's Code128 reader.
    const s = toggleScanFormat(all, 'gs1-128', false);
    expect(readerFormats(s)).toContain('Code128');
    expect(acceptsResult(s, GS1_128_SCAN)).toBe(false);
    // A UPC-A read as EAN-13 resolves to UPC-A.
    expect(acceptsResult(toggleScanFormat(all, 'upca', false), UPCA_AS_EAN13_SCAN)).toBe(false);
    expect(acceptsResult(toggleScanFormat(all, 'ean13', false), UPCA_AS_EAN13_SCAN)).toBe(true);
  });

  it('never turns the last format off', () => {
    const one = setAllScanFormats(all, false);
    expect(enabledScanFormatCount(one)).toBe(1);
    expect(formatFilterLabel(one)).toBe('QR Code');
    expect(readerFormats(one)).toEqual(['QRCode']);
    expect(toggleScanFormat(one, 'qr', false)).toBe(one);
    expect(
      parseSettings(
        serializeSettings({ ...one, disabledScanFormats: SCANNABLE_FORMATS.map((f) => f.id) })
      ).disabledScanFormats
    ).toEqual([]);
    expect(setAllScanFormats(one, true).disabledScanFormats).toEqual([]);
  });

  it('ignores formats it cannot scan', () => {
    expect(toggleScanFormat(all, 'hibc-codablock-f', false)).toBe(all);
  });
});
