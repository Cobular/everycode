import { utf8Encode } from './bytes';
import {
  codeJson,
  errorCorrectionLabel,
  hexDump,
  renderOptionRows,
  rowTimeLabel,
  scanTimeLabel,
  showCodeLine,
  symbolRows,
  textEncodingLabel,
  versionLabel,
  wrapDetailName,
} from './detail';
import { buildCreatedCode, planScan } from './identity';
import { setDeviceClock } from './local-dates';
import { renderStoredCode } from './render';
import {
  BINARY_SCAN,
  ECI_SCAN,
  GS1_128_SCAN,
  scanResult,
  UPCA_AS_EAN13_SCAN,
  WIFI_SCAN,
} from './test-fixtures';

let n = 0;
const ids = () => `id-${++n}`;
const scanned = (result = WIFI_SCAN) =>
  planScan({ result, source: 'camera', at: Date.UTC(2026, 10, 30, 9, 41) }, undefined, {
    newId: ids,
  }).code;
const rows = (r: { label: string; value: string }[]) =>
  Object.fromEntries(r.map((x) => [x.label, x.value]));

describe('wrapDetailName', () => {
  it('offers breaks after URL delimiters without splitting the scheme or escaped characters', () => {
    const url = 'https://docs.expo.dev/router/typed-routes?source=qr_code&path=%2Fdetail';
    expect(wrapDetailName(url, false).split('\u200b')).toEqual([
      'https://',
      'docs.',
      'expo.',
      'dev/',
      'router/',
      'typed-',
      'routes?',
      'source=qr_',
      'code&',
      'path=%2Fdetail',
    ]);
  });

  it('wraps scheme-less automatic and custom link names', () => {
    expect(wrapDetailName('localhost/router/typed-routes', true)).toBe(
      'localhost/\u200brouter/\u200btyped-\u200broutes'
    );
    expect(wrapDetailName('docs.expo.dev/router/typed-routes', false)).toBe(
      'docs.\u200bexpo.\u200bdev/\u200brouter/\u200btyped-\u200broutes'
    );
  });

  it('leaves a descriptive name and a plain identifier alone', () => {
    for (const name of ['Expo Router / Typed routes - reference', 'GYM-0042-7781']) {
      expect(wrapDetailName(name, false)).toBe(name);
    }
  });
});

describe('symbolRows', () => {
  it('lists a scanned QR code the way the decoder reported it', () => {
    const r = symbolRows(scanned());
    expect(r.map((x) => x.label)).toEqual([
      'Format',
      'Version & size',
      'Error correction',
      'Mask pattern',
      'Symbology identifier',
      'Content type',
      'ECI',
      'Text encoding',
      'Structured append',
      'Mirrored',
      'Inverted',
    ]);
    expect(rows(r)).toMatchObject({
      Format: 'QR Code',
      'Version & size': '4 · 33 × 33 modules',
      'Error correction': 'M · ~15% recoverable',
      'Mask pattern': '5',
      'Symbology identifier': ']Q1',
      'Content type': 'Text',
      ECI: 'None',
      'Text encoding': 'UTF-8 (inferred)',
      'Structured append': 'No',
      Mirrored: 'No',
      Inverted: 'No',
    });
  });

  it('takes the charset from the ECI, without "(inferred)"', () => {
    const r = rows(symbolRows(scanned(ECI_SCAN)));
    expect(r.ECI).toBe('26 · UTF-8');
    expect(r['Text encoding']).toBe('UTF-8');
  });

  it('leaves out rows a 1D code has no value for', () => {
    const gs1 = rows(symbolRows(scanned(GS1_128_SCAN)));
    expect(gs1).toMatchObject({
      Format: 'GS1-128',
      'Symbology identifier': ']C1',
      'Content type': 'GS1',
      'Text encoding': 'ASCII (inferred)',
    });
    expect(gs1['Mask pattern']).toBeUndefined();
    expect(gs1['Version & size']).toBeUndefined();
    expect(rows(symbolRows(scanned(UPCA_AS_EAN13_SCAN)))['Error correction']).toBeUndefined();
  });

  it('says binary payloads have no text encoding, and shows structured append', () => {
    expect(rows(symbolRows(scanned(BINARY_SCAN)))['Text encoding']).toBe('None (binary)');
    const part = scanned(
      scanResult({
        format: 'QRCode',
        text: 'Part two of three',
        version: '2',
        ecLevel: 'L',
        symbologyIdentifier: ']Q1',
        sequence: { size: 3, index: 1, id: '7' },
        isMirrored: true,
      })
    );
    expect(rows(symbolRows(part))).toMatchObject({
      'Structured append': '2 of 3 · id 7',
      Mirrored: 'Yes',
      'Version & size': '2 · 25 × 25 modules',
    });
  });

  it('describes created codes from their render', () => {
    const code = buildCreatedCode(
      {
        format: 'qr',
        text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;',
        renderOptions: { eclevel: 'Q' },
      },
      { id: 'c1', at: 1 }
    );
    const render = renderStoredCode(code);
    if (!render.ok) throw new Error(render.message);
    const r = rows(symbolRows(code, { version: render.version, modules: render.modules }));
    expect(r['Version & size']).toMatch(/^\d+ · \d+ × \d+ modules$/);
    expect(r['Error correction']).toBe('Q · ~25% recoverable');
    expect(r['Text encoding']).toBe('UTF-8');
    expect(r['Mask pattern']).toBeUndefined();
    expect(r.Mirrored).toBeUndefined();
  });
});

describe('labels', () => {
  const qr = { format: 'qr', symbol: { zxingFormat: 'QRCode' } };
  it('sizes QR, Micro QR and rMQR versions', () => {
    expect(versionLabel(qr, '40')).toBe('40 · 177 × 177 modules');
    expect(versionLabel({ format: 'microqr', symbol: {} }, 'M2')).toBe('M2 · 13 × 13 modules');
    expect(versionLabel({ format: 'rmqr', symbol: {} }, 'R11x43')).toBe('R11x43 · 11 × 43 modules');
    expect(versionLabel({ format: 'gs1-datamatrix', symbol: {} }, '20x20')).toBe('20 × 20 modules');
    expect(versionLabel({ format: 'aztec', symbol: {} }, '5')).toBe('5');
  });

  it('adds recovery to QR error correction only', () => {
    expect(errorCorrectionLabel(qr, 'H')).toBe('H · ~30% recoverable');
    expect(errorCorrectionLabel({ format: 'pdf417', symbol: {} }, '5')).toBe('5');
  });

  it('infers Latin-1 when the bytes are not UTF-8', () => {
    expect(
      textEncodingLabel({
        kind: 'scanned',
        bytes: Uint8Array.from([0x47, 0x72, 0xfc, 0xdf, 0x65]),
        text: 'Grüße',
        contentType: 'text',
        eci: null,
      })
    ).toBe('ISO-8859-1 (inferred)');
  });

  it('lists render options', () => {
    expect(rows(renderOptionRows({ eclevel: 'M', barcolor: '1c1c1e', quietZone: false }))).toEqual({
      'Error correction': 'M',
      Size: 'Auto',
      Colors: '#1C1C1E on #FFFFFF',
      'Quiet zone': 'No',
    });
  });
});

describe('times', () => {
  afterEach(() => setDeviceClock(() => null));
  const now = new Date(2026, 10, 30, 12, 0);

  it('follows the 24-hour setting', () => {
    setDeviceClock(() => true);
    expect(rowTimeLabel(new Date(2026, 10, 29, 20, 4).getTime(), now)).toBe('20:04');
    expect(scanTimeLabel(new Date(2026, 10, 30, 0, 5).getTime(), now)).toBe('Today, 00:05');
  });

  it('labels Library rows by their group', () => {
    expect(rowTimeLabel(new Date(2026, 10, 30, 9, 41).getTime(), now)).toBe('9:41 AM');
    expect(rowTimeLabel(new Date(2026, 10, 29, 20, 4).getTime(), now)).toBe('8:04 PM');
    expect(rowTimeLabel(new Date(2026, 10, 26, 8, 0).getTime(), now)).toBe('Thu');
    expect(rowTimeLabel(new Date(2026, 9, 3, 8, 0).getTime(), now)).toBe('Oct 3');
    expect(rowTimeLabel(new Date(2025, 11, 31, 8, 0).getTime(), now)).toBe('Dec 31, 2025');
  });

  it('labels scan history rows', () => {
    expect(scanTimeLabel(new Date(2026, 10, 30, 9, 41).getTime(), now)).toBe('Today, 9:41 AM');
    expect(scanTimeLabel(new Date(2026, 10, 29, 20, 4).getTime(), now)).toBe('Yesterday, 8:04 PM');
    expect(scanTimeLabel(new Date(2026, 10, 27, 18, 2).getTime(), now)).toBe('Nov 27, 6:02 PM');
  });
});

describe('hexDump', () => {
  const wifi = utf8Encode(WIFI_SCAN.text);
  it('uses 16 bytes a row when the whole row fits, else 8', () => {
    // 71 characters for a 16-byte row; 39 for 8.
    expect(hexDump(wifi, 71 * 7.5, 7.5)).toMatchObject({ perRow: 16, scroll: false });
    expect(hexDump(wifi, 70 * 7.5, 7.5)).toMatchObject({ perRow: 8, scroll: false });
    expect(hexDump(wifi, 38 * 7.5, 7.5)).toMatchObject({ perRow: 8, scroll: true });
  });

  it('pads a short last row so the ASCII column stays aligned', () => {
    const dump = hexDump(wifi, 326, 7.5);
    expect(dump.perRow).toBe(8);
    expect(dump.rows[0]).toEqual({
      offset: '0000',
      hex: '57 49 46 49 3A 54 3A 57',
      ascii: 'WIFI:T:W',
    });
    const last = dump.rows[dump.rows.length - 1]!;
    expect(last.hex.length).toBe(23);
    expect(last.ascii).toBe('e;;');
  });
});

describe('codeJson', () => {
  it('exports the code, its parsed fields and its scans', () => {
    const code = scanned();
    const doc = JSON.parse(
      codeJson(code, [
        { id: 's1', codeId: code.id, at: Date.UTC(2026, 10, 30), source: 'camera', quad: null },
      ])
    );
    expect(doc).toMatchObject({
      name: 'Hollow Oak Guest',
      kind: 'scanned',
      format: { id: 'qr', name: 'QR Code' },
      type: { id: 'wifi', name: 'Wi-Fi', label: 'Wi-Fi network' },
      text: WIFI_SCAN.text,
      contentType: 'text',
      eci: null,
      textEncoding: 'UTF-8 (inferred)',
      scans: [{ at: '2026-11-30T00:00:00.000Z', source: 'camera' }],
    });
    expect(doc.bytes.length).toBe(WIFI_SCAN.text.length);
    expect(doc.bytes.hex.startsWith('57 49 46 49')).toBe(true);
    expect(doc.fields.find((f: { key: string }) => f.key === 'password').value).toBe(
      'sourdough-starter'
    );
  });
});

describe('showCodeLine', () => {
  it('shows plain data, but only the type for structured content', () => {
    const gym = buildCreatedCode({ format: 'code128', text: 'GYM-0042-7781' }, { id: 'g', at: 1 });
    expect(showCodeLine(gym)).toBe('Code 128 · GYM-0042-7781');
    expect(showCodeLine(scanned())).toBe('QR Code · Wi-Fi');
    expect(showCodeLine({ format: 'qr', parsedType: 'text', text: 'a'.repeat(60) })).toBe(
      `QR Code · ${'a'.repeat(39)}…`
    );
    expect(showCodeLine({ format: 'ean13', parsedType: 'gs1', text: '4006381333931' })).toBe(
      'EAN-13'
    );
  });
});
