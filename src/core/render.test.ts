/**
 * @jest-environment node
 */
import { drawingSVG, render as bwipRender } from 'bwip-js/generic';

import { latin1Decode, latin1Encode, utf8Encode } from './bytes';
import { code39Basic, encodedText, expandUpce, FORMATS, getFormat } from './formats';
import { scannedCodeFields } from './model';
import { codePdf } from './pdf';
import { codePng, encodePng, pngScale, rasterizeSvg } from './png';
import {
  checkColors,
  CODE_COLOR_PRESETS,
  compressUpca,
  issnFromEan,
  codeColors,
  contrastRatio,
  editableText,
  normalizeColor,
  quietZone,
  renderCode,
  renderStoredCode,
  storedRenderInput,
} from './render';
import { BINARY_SCAN, GS1_128_SCAN, UPCA_AS_EAN13_SCAN, WIFI_SCAN } from './test-fixtures';
import { parseBwipSvg, parsePathData } from './vector';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const zxing = require('zxing-wasm/reader') as typeof import('zxing-wasm/reader');

const fmt = (id: string) => {
  const f = getFormat(id);
  if (!f) throw new Error(`no format ${id}`);
  return f;
};

const WIFI = 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;';
const VCARD = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'N:Okafor;Adaeze;;;',
  'FN:Adaeze Okafor',
  'ORG:Hollow Oak Bakery',
  'TEL;TYPE=CELL:+44 7700 900123',
  'EMAIL:adaeze@hollowoak.example',
  'END:VCARD',
].join('\r\n');
const BCBP = 'M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100';
const GS1_HRI = '(01)09521234543213(17)271231(10)ABC123';

async function read(png: Uint8Array) {
  const results = await zxing.readBarcodes(png, { tryHarder: true, textMode: 'Plain' });
  return results[0];
}

beforeAll(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const wasm = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await zxing.prepareZXingModule({ overrides: { wasmBinary: wasm }, fireImmediately: true });
});

describe('renderCode', () => {
  it('draws every creatable format’s example as SVG', () => {
    const creatable = FORMATS.filter((f) => f.creatable);
    expect(creatable).toHaveLength(94);
    for (const f of creatable) {
      const r = renderCode({ format: f.id, text: f.input.example });
      expect([f.id, r.ok]).toEqual([f.id, true]);
      if (!r.ok) continue;
      expect(r.svg.startsWith('<svg viewBox="0 0 ')).toBe(true);
      expect(r.width).toBeGreaterThan(0);
      expect(r.height).toBeGreaterThan(0);
      // Always on an opaque light background, so the SVG stands alone on any theme.
      expect(r.svg).toContain('<rect width="100%" height="100%" fill="#FFFFFF" />');
    }
  });

  it('returns checkInput’s problem for bad input', () => {
    expect(renderCode({ format: 'ean13', text: '9520123456789' })).toEqual({
      ok: false,
      problem: 'check-digit',
      message: 'The check digit is wrong',
    });
    expect(renderCode({ format: 'ean13', text: '95201234ABC' })).toMatchObject({
      ok: false,
      problem: 'characters',
    });
    expect(renderCode({ format: 'qr', text: '' })).toMatchObject({ problem: 'empty' });
    expect(renderCode({ format: 'gs1-128', text: '(01)12345' })).toMatchObject({
      problem: 'syntax',
    });
    expect(renderCode({ format: 'qr-model1', text: 'x' })).toMatchObject({
      problem: 'not-creatable',
    });
    expect(renderCode({ format: 'zxing:Foo', text: 'x' })).toMatchObject({
      problem: 'unknown-format',
    });
  });

  it('draws a scanned EAN add-on beside the main symbol', () => {
    const plain = renderCode({ format: 'isbn', text: '9780062936066' });
    for (const [format, text] of [
      ['isbn', '9780062936066 13208'],
      ['isbn', '978-0-06-293606-6 13208'],
      ['ean13', '9780062936066 13208'],
      ['upca', '016291441316 12'],
    ] as const) {
      const drawn = renderCode({ format, text });
      expect(drawn).toMatchObject({ ok: true });
      // Wider than the main symbol alone: the add-on is there.
      if (drawn.ok && plain.ok && format !== 'upca')
        expect(drawn.width).toBeGreaterThan(plain.width);
    }
    // The main number still has to be right, and other formats keep their spaces as data.
    expect(renderCode({ format: 'ean13', text: '97800629 13208' })).toMatchObject({ ok: false });
    expect(renderCode({ format: 'code128', text: 'AB 12' })).toMatchObject({ ok: true });
  });

  it('reports bwip-js’s reason when a fixed size is too small', () => {
    const r = renderCode({ format: 'qr', text: VCARD, options: { version: '1' } });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problem).toBe('render');
      expect(r.message).not.toMatch(/^bwipp/);
      expect(r.message.length).toBeGreaterThan(5);
    }
  });

  it('names the QR version and size it picked', () => {
    const r = renderCode({ format: 'qr', text: WIFI, options: { eclevel: 'M' } });
    expect(r).toMatchObject({ ok: true, version: '4', sizeLabel: 'v4 · 33×33' });
    const h = renderCode({ format: 'qr', text: WIFI, options: { eclevel: 'H' } });
    expect(h).toMatchObject({ ok: true, version: '6', sizeLabel: 'v6 · 41×41' });
    const fixed = renderCode({ format: 'qr', text: WIFI, options: { version: '10' } });
    expect(fixed).toMatchObject({ ok: true, version: '10', modules: { columns: 57, rows: 57 } });
  });

  it('names Micro QR, rMQR, Data Matrix and Han Xin sizes', () => {
    expect(renderCode({ format: 'micro-qr', text: '01234567' })).toMatchObject({
      version: 'M2',
      sizeLabel: 'M2 · 13×13',
    });
    expect(renderCode({ format: 'rmqr', text: 'LOT A123' })).toMatchObject({
      version: 'R11x27',
      sizeLabel: 'R11×27',
    });
    expect(renderCode({ format: 'datamatrix', text: 'SN 4711-0815' })).toMatchObject({
      version: '14x14',
    });
    expect(
      renderCode({ format: 'datamatrix', text: 'SN 4711-0815', options: { version: '24x24' } })
    ).toMatchObject({ version: '24x24', sizeLabel: '24×24' });
    expect(renderCode({ format: 'hanxin', text: 'Han Xin' })).toMatchObject({
      version: '1',
      sizeLabel: 'v1 · 23×23',
    });
    expect(renderCode({ format: 'hanxin', text: '汉信码 Han Xin' })).toMatchObject({
      version: '2',
    });
    expect(renderCode({ format: 'ean13', text: '9520123456788' })).not.toHaveProperty('version');
  });

  it('adds the format’s quiet zone unless it is turned off', () => {
    const on = renderCode({ format: 'qr', text: WIFI });
    const off = renderCode({ format: 'qr', text: WIFI, options: { quietZone: false } });
    if (!on.ok || !off.ok) throw new Error('render failed');
    // 4 modules of 2 points each side, at scale 2.
    expect(on.width - off.width).toBe(2 * 8 * 2);
    expect(off.width).toBe(33 * 2 * 2);
    expect(quietZone(fmt('ean13'))).toEqual({ x: 10, y: 2 });
    expect(quietZone(fmt('pdf417'))).toEqual({ x: 2, y: 2 });
    expect(quietZone(fmt('datamatrix'))).toEqual({ x: 4, y: 4 });
  });

  it('applies error correction only where the format has it', () => {
    const r = renderCode({ format: 'qr', text: WIFI, options: { eclevel: 'Q' } });
    expect(r.ok && r.bwipOptions.eclevel).toBe('Q');
    const dm = renderCode({
      format: 'datamatrix',
      text: 'SN 4711-0815',
      options: { eclevel: 'Q' },
    });
    expect(dm.ok && dm.bwipOptions).not.toHaveProperty('eclevel');
    const hx = renderCode({ format: 'hanxin', text: 'Han Xin', options: { eclevel: 'L4' } });
    expect(hx.ok && hx.bwipOptions.eclevel).toBe('L4');
  });

  it('keeps codes dark on light', () => {
    expect(normalizeColor('#2f5bea')).toBe('2F5BEA');
    expect(normalizeColor('fff')).toBe('FFFFFF');
    expect(normalizeColor('blue')).toBeNull();
    expect(contrastRatio('000000', 'FFFFFF')).toBeCloseTo(21);
    expect(checkColors('2F5BEA', 'FFFFFF')).toBe(true);
    // Inverted, washed out and invalid colours are refused...
    expect(checkColors('FFFFFF', '000000')).toBe(false);
    expect(checkColors('BBBBBB', 'FFFFFF')).toBe(false);
    expect(checkColors('nope', 'FFFFFF')).toBe(false);
    for (const p of CODE_COLOR_PRESETS)
      expect([p.id, checkColors(p.bar, p.background)]).toEqual([p.id, true]);
    // ...and drawing falls back to black on white rather than inverting the code.
    expect(codeColors({ barcolor: 'FFFFFF', backgroundcolor: '000000' })).toEqual({
      bar: '000000',
      background: 'FFFFFF',
    });
    const r = renderCode({
      format: 'qr',
      text: WIFI,
      options: { barcolor: 'FFFFFF', backgroundcolor: '1C1C1E' },
    });
    expect(r.ok && r.svg).toContain('fill="#FFFFFF" />');
    expect(r.ok && r.svg).toContain('fill="#000000"');
    const navy = renderCode({
      format: 'ean13',
      text: '9520123456788',
      options: { barcolor: '1B2A4A' },
    });
    expect(navy.ok && navy.svg.toUpperCase()).toContain('STROKE="#1B2A4A"');
    expect(navy.ok && navy.svg).not.toContain('#000000');
  });

  it('ignores render options that would recolour or rotate a code', () => {
    const r = renderCode({
      format: 'qr',
      text: WIFI,
      options: { extra: { rotate: 'I', backgroundcolor: '000000', barcolor: 'FFFFFF' } },
    });
    expect(r.ok && r.bwipOptions).toMatchObject({ barcolor: '000000', backgroundcolor: 'FFFFFF' });
    expect(r.ok && r.bwipOptions).not.toHaveProperty('rotate');
  });
});

describe('editableText', () => {
  it('turns decoded text back into the payload the editor holds', () => {
    expect(editableText(fmt('gs1-128'), GS1_128_SCAN.text)).toBe(
      '(01)09521234543213(3103)000123(10)ABC123'
    );
    expect(editableText(fmt('gs1-128'), GS1_HRI)).toBe(GS1_HRI);
    expect(editableText(fmt('upca'), UPCA_AS_EAN13_SCAN.text)).toBe('036000291452');
    expect(editableText(fmt('pzn'), '-12345678')).toBe('12345678');
    expect(editableText(fmt('code32'), 'A012345676')).toBe('012345676');
    expect(editableText(fmt('qr'), WIFI)).toBe(WIFI);
    expect(editableText(fmt('upce'), '0012345000065')).toBe('01234565');
    expect(compressUpca('036000291452')).toBeNull();
    expect(editableText(fmt('issn'), '9770317847001')).toBe('0317-8471 00');
    expect(issnFromEan('9771144875007')).toBe('1144-875X 00');
    expect(editableText(fmt('hibc-code39'), 'a999BJC5D6E71.')).toBe('A999BJC5D6E71');
  });
});

describe('renderStoredCode', () => {
  const scanned = (result: typeof WIFI_SCAN) => ({
    kind: 'scanned' as const,
    renderOptions: null,
    ...scannedCodeFields(result, new Date(2026, 10, 30)),
  });

  it('redraws scanned codes from what the reader decoded', async () => {
    for (const fixture of [WIFI_SCAN, GS1_128_SCAN, UPCA_AS_EAN13_SCAN, BINARY_SCAN]) {
      const code = scanned(fixture);
      const r = renderStoredCode(code);
      expect([code.format, r.ok]).toEqual([code.format, true]);
    }
    const binary = scanned(BINARY_SCAN);
    const png = codePng({ format: binary.format, text: binary.text, bytes: binary.bytes });
    if (!png.ok) throw new Error(png.message);
    const result = await read(png.png);
    expect(latin1Decode(result.bytes)).toBe(latin1Decode(BINARY_SCAN.bytes));
  });

  // Made-up numbers in the shape of a phone box's label.
  const BOX_LINK =
    'https://example.com/127483/01/09521234543213/21/ABC123?8040=490154203237518&8042=89049032000000000000000000000000';

  it.each([
    ['gs1-digital-link', BOX_LINK, 'an AI bwip-js has no rule for'],
    ['gs1-digital-link', 'https://example.com/01/09521234543214', 'a wrong check digit'],
    ['gs1-datamatrix', '21ABC123', 'a serial number without its GTIN'],
    ['gs1-128', '010952123454321317261399', 'an impossible date'],
  ])('redraws a scanned %s that breaks GS1 rules: %s (%s)', async (format, text) => {
    const code = { format, text, bytes: utf8Encode(text), contentType: 'text' as const };
    const input = storedRenderInput({ kind: 'scanned', renderOptions: null, ...code });
    const png = codePng(input);
    if (!png.ok) throw new Error(png.message);
    expect(latin1Decode((await read(png.png)).bytes)).toBe(text);
  });

  it('still checks GS1 data in codes being created', () => {
    const problem = (format: string, text: string) => {
      const r = renderCode({ format, text });
      return r.ok ? null : r.problem;
    };
    expect(problem('gs1-digital-link', 'https://example.com/01/09521234543214')).toBe('syntax');
    expect(problem('gs1-datamatrix', '(01)09521234543213(17)261399')).toBe('syntax');
    expect(problem('gs1-datamatrix', '(21)ABC123')).toBe('render');
    // Copying a scanned label must work.
    expect(problem('gs1-digital-link', BOX_LINK)).toBeNull();
  });

  it('redraws created codes with their own options', () => {
    const r = renderStoredCode({
      kind: 'created',
      format: 'qr',
      text: WIFI,
      bytes: utf8Encode(WIFI),
      contentType: 'text',
      renderOptions: { eclevel: 'H', quietZone: false },
    });
    expect(r).toMatchObject({ ok: true, version: '6', width: 41 * 4 });
  });
});

describe('PNG', () => {
  it('fills bars and modules on whole pixels', () => {
    const svg =
      '<svg viewBox="0 0 10 4" xmlns="http://www.w3.org/2000/svg">\n' +
      '<rect width="100%" height="100%" fill="#FFFFFF" />\n' +
      '<path stroke="#000000" stroke-width="2" d="M3 4L3 0M8 4L8 0" />\n</svg>\n';
    const bmp = rasterizeSvg(svg);
    expect(bmp.width).toBe(10);
    expect(Array.from(bmp.data.slice(0, 10)).join('')).toBe('0011000110');
    const evenodd =
      '<svg viewBox="0 0 4 4" xmlns="http://www.w3.org/2000/svg">\n' +
      '<path d="M0 0L4 0L4 4L0 4ZM1 1L3 1L3 3L1 3Z" fill-rule="evenodd" />\n</svg>\n';
    expect(Array.from(rasterizeSvg(evenodd).data).join('')).toBe('1111100110011111');
  });

  it('writes a valid two-colour PNG', () => {
    const png = encodePng(
      { width: 9, height: 1, data: Uint8Array.from([1, 0, 1, 0, 1, 0, 1, 0, 1]) },
      { ink: '1B2A4A', background: 'FFFFFF' },
      144
    );
    expect(Array.from(png.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(latin1Decode(png.slice(12, 16))).toBe('IHDR');
    expect(latin1Decode(png)).toContain('PLTE');
    expect(latin1Decode(png)).toContain('pHYs');
    expect(latin1Decode(png.slice(-8, -4))).toBe('IEND');
  });

  it('picks a whole-number scale for the target size', () => {
    expect(pngScale(58, 58)).toBe(18);
    expect(pngScale(115, 75)).toBe(9);
    expect(pngScale(2000, 50)).toBe(1);
  });

  it.each([
    ['qr', WIFI],
    ['qr', VCARD],
    ['qr', 'https://everycode.cobular.com/formats?filter=create-only#common'],
    ['qr', 'Grüße aus Köln · 東京 🚲'],
    ['aztec', BCBP],
    ['pdf417', BCBP],
    ['datamatrix', 'SN 4711-0815'],
    ['gs1-datamatrix', GS1_HRI],
    ['gs1-128', GS1_HRI],
    ['ean13', '9520123456788'],
    ['ean8', '9638507'],
    ['upca', '036000291452'],
    ['isbn', '978-0-306-40615-7'],
    ['itf14', '15400141288763'],
    ['code128', 'PO-4500012345/7'],
    ['code39', 'EVERYCODE-42'],
    ['codabar', 'A40156B'],
    ['micro-qr', '01234567'],
    ['rmqr', 'LOT A123'],
    ['maxicode', 'Parcel 1Z999AA10123456784'],
    ['databar-expanded', '(01)09521234543213(3103)000123'],
    ['swiss-qr', fmt('swiss-qr').input.example],
  ])('%s round-trips through PNG and zxing: %j', async (id, text) => {
    const f = fmt(id);
    const png = codePng({ format: id, text, options: { eclevel: 'M' } });
    if (!png.ok) throw new Error(png.message);
    // MaxiCode has a fixed physical size, so bwip-js scales it less than linearly.
    expect(Math.max(png.width, png.height)).toBeGreaterThanOrEqual(id === 'maxicode' ? 800 : 1024);
    const result = await read(png.png);
    expect(result).toBeDefined();
    // Readers report UPC-A as the EAN-13 it is (a leading zero).
    const expected = (id === 'upca' ? '0' : '') + encodedText(f, text);
    expect(latin1Decode(result.bytes)).toBe(latin1Decode(utf8Encode(expected)));
  });

  it('draws raw bytes exactly', async () => {
    const bytes = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x80,
    ]);
    const png = codePng({ format: 'qr', text: '', bytes });
    if (!png.ok) throw new Error(png.message);
    const result = await read(png.png);
    expect(Array.from(result.bytes)).toEqual(Array.from(bytes));
    expect(renderCode({ format: 'code128', text: '', bytes })).toMatchObject({
      ok: false,
      problem: 'characters',
    });
  });

  it('keeps custom colours in the palette', async () => {
    const png = codePng({ format: 'qr', text: WIFI, options: { barcolor: '1B2A4A' } });
    if (!png.ok) throw new Error(png.message);
    const plte = latin1Decode(png.png).indexOf('PLTE');
    expect(Array.from(png.png.slice(plte + 4, plte + 10))).toEqual([
      255, 255, 255, 0x1b, 0x2a, 0x4a,
    ]);
    expect((await read(png.png)).text).toBe(WIFI);
  });
});

describe('every scannable format', () => {
  const READS_AS: Record<string, string> = {
    'aztec-compact': 'aztec',
    'pdf417-compact': 'pdf417',
    'databar-truncated': 'databar-omni',
    'databar-stacked-omni': 'databar-stacked',
    logmars: 'code39',
  };
  const both = FORMATS.filter((f) => f.scannable && f.creatable);

  it.each(both.map((f) => [f.id, f] as const))(
    '%s: PNG → zxing → editableText → same symbol',
    async (id, f) => {
      const png = codePng({
        format: id,
        text: f.input.example,
        options: id === 'datamatrix-dmre' ? { version: '8x96' } : undefined,
      });
      if (!png.ok) throw new Error(`${id}: ${png.message}`);
      const result = await read(png.png);
      expect(result).toBeDefined();
      if (READS_AS[id]) return;
      // What the library stores for this scan redraws to the same bytes.
      const code = scannedCodeFields(
        { ...result, position: result.position as never } as never,
        new Date(2026, 10, 30)
      );
      const redraw = renderStoredCode({ kind: 'scanned', renderOptions: null, ...code });
      expect([id, redraw.ok]).toEqual([id, true]);
      const again = editableText(f, result.text);
      const decoded = latin1Decode(result.bytes);
      const redrawn = encodedText(f, again);
      if (id === 'upca') expect(`0${redrawn}`).toBe(decoded);
      else if (id === 'upce') expect(`0${expandUpce(redrawn)}`).toBe(decoded);
      else if (id === 'hibc-code39') expect(redrawn).toBe(code39Basic(decoded));
      else if (id === 'ismn') expect(again).toBe(decoded);
      else expect([id, latin1Decode(utf8Encode(redrawn))]).toEqual([id, decoded]);
    }
  );
});

describe('human-readable text', () => {
  // OCR-A, which bwip-js embeds, may not be distributed for profit (THIRD_PARTY_NOTICES.md).
  const fontsUsed = (options: Record<string, unknown>) => {
    const fonts = new Set<string>();
    const svg = drawingSVG();
    const text = svg.text.bind(svg);
    svg.text = (x, y, str, rgb, font) => {
      fonts.add(font.name);
      text(x, y, str, rgb, font);
    };
    bwipRender(options as never, svg);
    return fonts;
  };

  it.each(['isbn', 'ismn', 'issn'])('%s draws its top line in OCR-B', (id) => {
    const r = renderCode({ format: id, text: fmt(id).input.example });
    if (!r.ok) throw new Error(r.message);
    expect([...fontsUsed(r.bwipOptions)]).toEqual(['OCR-B']);
  });

  it('no created format draws text in OCR-A', () => {
    const used = FORMATS.filter((f) => f.creatable).flatMap((f) => {
      const r = renderCode({
        format: f.id,
        text: f.input.example,
        options: f.id === 'datamatrix-dmre' ? { version: '8x96' } : undefined,
      });
      if (!r.ok) throw new Error(`${f.id}: ${r.message}`);
      return [...fontsUsed(r.bwipOptions)].map((font) => `${f.id}: ${font}`);
    });
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((u) => !u.endsWith(': OCR-B'))).toEqual([]);
  });
});

describe('PDF', () => {
  it('writes a one-page vector PDF with a valid cross-reference table', () => {
    const r = codePdf({ format: 'qr', text: WIFI }, 'Hollow Oak Guest');
    if (!r.ok) throw new Error(r.message);
    const s = latin1Decode(r.pdf);
    expect(s.startsWith('%PDF-1.4\n')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    // QR v4 plus a 4-module quiet zone, 2 points per module.
    expect([r.width, r.height]).toEqual([(33 + 8) * 2, (33 + 8) * 2]);
    expect(s).toContain('/MediaBox [0 0 82 82]');
    expect(s).toContain('/Title (Hollow Oak Guest)');
    expect(s).toContain('\nf*\n');
    const xref = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...s.matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) =>
      expect(s.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
    );
    const length = Number(/\/Length (\d+)/.exec(s)![1]);
    const start = s.indexOf('stream\n') + 'stream\n'.length;
    expect(s.slice(start + length, start + length + 10)).toBe('\nendstream');
  });

  it('draws text as glyph outlines and bars as rectangles', () => {
    const r = codePdf({ format: 'ean13', text: '9520123456788' });
    if (!r.ok) throw new Error(r.message);
    const s = latin1Decode(r.pdf);
    expect(s).toMatch(/ c\n/);
    expect(s).toMatch(/ l\n/);
  });
});

describe('vector', () => {
  it('reads curves, turning quadratics into cubics', () => {
    const segs = parsePathData('M0 0Q10 0 10 10Z');
    const c = segs[1];
    if (c.type !== 'C') throw new Error('expected a curve');
    expect(c.c1[0]).toBeCloseTo(20 / 3);
    expect(c.c1[1]).toBe(0);
    expect(c.c2[0]).toBe(10);
    expect(c.c2[1]).toBeCloseTo(10 / 3);
    expect(c.to).toEqual([10, 10]);
  });

  it('reads clip paths (Swiss QR cross)', () => {
    const r = renderCode({ format: 'swiss-qr', text: fmt('swiss-qr').input.example });
    if (!r.ok) throw new Error(r.message);
    const v = parseBwipSvg(r.svg);
    expect(v.shapes.some((s) => s.clip)).toBe(true);
    expect(latin1Encode('x')).toHaveLength(1);
  });
});
