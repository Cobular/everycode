import { buildCreatedCode, latin1Decode, scannedCodeFields, utf8Decode, type Code } from '@/core';
import { GS1_128_SCAN, WIFI_SCAN } from '@/core/test-fixtures';

import { renderCode } from '@/core';

import { peekDisplay, renderCached, renderForDisplay, renderKey, renderLater } from './cache';
import { exportBytes, exportCode, printCode, shareCode } from './export';
import { exportFilename, exportSourceFromCode, printHtml } from './export-shared';
import { codeBox } from './layout';

const written: { uri: string; bytes: Uint8Array }[] = [];

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    uri: string;
    exists = false;
    constructor(dir: string, name: string) {
      this.uri = `${dir}/${encodeURIComponent(name)}`;
    }
    delete() {}
    create() {}
    async write(bytes: Uint8Array) {
      written.push({ uri: this.uri, bytes });
    }
  },
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }));
jest.mock('expo-print', () => ({ printAsync: jest.fn(async () => {}) }));

const NOW = new Date(2026, 10, 30, 12, 0).getTime();
const WIFI = 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;';

function scanned(result: typeof WIFI_SCAN): Code {
  return {
    id: 's1',
    kind: 'scanned',
    ...scannedCodeFields(result, new Date(NOW)),
    name: null,
    notes: '',
    starred: false,
    renderOptions: null,
    copiedFromId: null,
    identity: 'x',
    scanCount: 1,
    lastScannedAt: NOW,
    lastUsedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('codeBox', () => {
  it('fills a width with a 1D code’s aspect ratio', () => {
    const box = codeBox(230, 150, 343);
    expect(box.width).toBe(343);
    expect(box.height).toBeCloseTo((343 * 150) / 230);
    expect(box.symbolWidth).toBeCloseTo(343);
    expect(box.symbolHeight).toBeCloseTo(box.height);
  });

  it('contains and centres a code in a fixed tile, inside its padding', () => {
    expect(codeBox(164, 164, 44, 44, 4)).toEqual({
      width: 44,
      height: 44,
      symbolWidth: 36,
      symbolHeight: 36,
    });
    expect(codeBox(200, 100, 100, 100)).toMatchObject({ symbolWidth: 100, symbolHeight: 50 });
    expect(codeBox(80, 40, undefined, 20)).toMatchObject({ width: 40, height: 20 });
    expect(codeBox(80, 40)).toMatchObject({ width: 80, height: 40 });
  });
});

describe('renderCached', () => {
  it('returns the same result for the same input', () => {
    const a = renderCached({ format: 'qr', text: WIFI, options: { eclevel: 'M' } });
    const b = renderCached({ format: 'qr', text: WIFI, options: { eclevel: 'M' } });
    expect(a).toBe(b);
    expect(renderCached({ format: 'qr', text: WIFI, options: { eclevel: 'H' } })).not.toBe(a);
    expect(renderKey({ format: 'qr', text: '', bytes: Uint8Array.from([255, 0]) })).toContain(
      'FF00'
    );
  });
});

describe('renderForDisplay', () => {
  const GTIN = '5901234123457';
  const BOARDING = 'M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100';

  it('crops the quiet zone off the one drawing instead of drawing again', () => {
    for (const [format, text] of [
      ['qr', WIFI],
      ['ean13', GTIN],
      ['pdf417', BOARDING],
    ] as const) {
      const full = renderForDisplay({ format, text });
      const cropped = renderForDisplay({ format, text, options: { quietZone: false } });
      const direct = renderCode({ format, text, options: { quietZone: false } });
      if (!full.ok || !cropped.ok || !direct.ok) throw new Error(`${format} did not draw`);
      // The same size as drawing it without a quiet zone, from the same paths as the full one.
      expect([cropped.width, cropped.height]).toEqual([direct.width, direct.height]);
      expect(cropped.width).toBeLessThan(full.width);
      const paths = (svg: string) => svg.slice(svg.indexOf('<path'));
      expect(paths(cropped.svg)).toBe(paths(full.svg));
      const pad = (full.width - cropped.width) / 2;
      expect(cropped.svg).toContain(`viewBox="${pad} `);
    }
  });

  it('shares one drawing between quiet zone on, off and unset', () => {
    const text = 'https://everycode.example/shared';
    const unset = renderForDisplay({ format: 'qr', text, options: {} });
    const on = renderForDisplay({ format: 'qr', text, options: { quietZone: true } });
    expect(on).toBe(unset);
    expect(peekDisplay({ format: 'qr', text, options: { quietZone: false } })).toBeUndefined();
  });

  it('keeps a failure as it is', () => {
    const bad = renderForDisplay({ format: 'ean13', text: 'abc', options: { quietZone: false } });
    expect(bad.ok).toBe(false);
  });
});

describe('renderLater', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('draws after the current work, once for every tile waiting on the same code', () => {
    const input = { format: 'code128', text: 'LATER-0001', options: { quietZone: false } };
    const a = jest.fn();
    const b = jest.fn();
    renderLater(input, a);
    renderLater({ ...input }, b);
    expect(peekDisplay(input)).toBeUndefined();
    expect(a).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledWith(a.mock.calls[0][0]);
    expect(peekDisplay(input)).toBe(a.mock.calls[0][0]);
  });

  it('skips a tile that went away before its turn', () => {
    const input = { format: 'code128', text: 'LATER-0002' };
    const done = jest.fn();
    renderLater(input, done)();
    jest.runAllTimers();
    expect(done).not.toHaveBeenCalled();
    expect(peekDisplay(input)).toBeUndefined();
  });
});

describe('export sources and files', () => {
  it('names files after the code', () => {
    const created = buildCreatedCode(
      { format: 'qr', text: WIFI, name: 'Shop / Wi-Fi: "guest"' },
      { id: 'c1', at: NOW }
    );
    const source = exportSourceFromCode(created);
    expect(source).toMatchObject({ format: 'qr', text: WIFI, name: 'Shop / Wi-Fi: "guest"' });
    expect(exportFilename(source, 'png')).toBe('Shop - Wi-Fi- -guest-.png');
    expect(exportFilename({ format: 'ean13', text: '9520123456788' }, 'pdf')).toBe('EAN-13.pdf');
    expect(exportFilename({ format: 'qr', text: 'x', name: '...' }, 'svg')).toBe('QR Code.svg');
  });

  it('exports scanned codes from what was read', () => {
    const source = exportSourceFromCode(scanned(GS1_128_SCAN));
    expect(source.text).toBe('(01)09521234543213(3103)000123(10)ABC123');
    expect(source.name).toBe('09521234543213');
    const svg = utf8Decode(exportBytes(source, 'svg'));
    expect(svg.startsWith('<svg viewBox=')).toBe(true);
  });

  it('writes PNG, SVG and PDF bytes', () => {
    const source = exportSourceFromCode(scanned(WIFI_SCAN));
    const png = exportBytes(source, 'png');
    expect(latin1Decode(png.slice(1, 4))).toBe('PNG');
    expect(latin1Decode(exportBytes(source, 'pdf').slice(0, 8))).toBe('%PDF-1.4');
    expect(() => exportBytes({ format: 'ean13', text: '123' }, 'png')).toThrow(
      'Use 12 or 13 characters'
    );
  });

  it('prints only the code and its name', () => {
    const html = printHtml({ format: 'qr', text: WIFI, name: 'Guest <Wi-Fi>' });
    expect(html).toContain('<svg viewBox="0 0 82 82"');
    expect(html).toContain('<p>Guest &lt;Wi-Fi&gt;</p>');
    expect(html).toContain('width: 60mm');
    expect(printHtml({ format: 'code128', text: 'PO-4500012345' })).toContain('width: 90mm');
  });
});

describe('native export', () => {
  it('writes to the cache and opens the share sheet', async () => {
    const Sharing = jest.requireMock('expo-sharing') as { shareAsync: jest.Mock };
    const Print = jest.requireMock('expo-print') as { printAsync: jest.Mock };
    const source = { format: 'qr', text: WIFI, name: 'Hollow Oak Guest' };
    const file = await exportCode(source, 'svg');
    expect(file).toEqual({
      uri: 'file:///cache/Hollow%20Oak%20Guest.svg',
      filename: 'Hollow Oak Guest.svg',
      mimeType: 'image/svg+xml',
    });
    expect(utf8Decode(written[written.length - 1].bytes)).toContain('<svg');
    await shareCode(source, 'pdf');
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/Hollow%20Oak%20Guest.pdf', {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Hollow Oak Guest.pdf',
    });
    await printCode(source);
    expect(Print.printAsync.mock.calls[0][0].html).toContain('<svg');
  });
});
