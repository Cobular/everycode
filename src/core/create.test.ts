/**
 * @jest-environment node
 */
import {
  duplicateEditor,
  editorParams,
  editorRoute,
  pickerCount,
  pickerFormats,
  pickerSections,
  recentCreated,
  startFormats,
} from './create';
import {
  editorTitle,
  formatChoices,
  newEditor,
  newEditorForFormat,
  renderInput,
  saveActions,
  saveRequest,
  setColors,
  setErrorCorrection,
  setField,
  setFormat,
} from './editor';
import { FORMATS, getFormat } from './formats';
import { buildCreatedCode } from './identity';
import { scannedCodeFields, type Code } from './model';
import { codePng } from './png';
import { WIFI_SCAN } from './test-fixtures';

const NOW = new Date(2026, 10, 30, 12, 0);

const WIFI = 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;';

function created(id: string, text: string, format: string, at: number): Code {
  return buildCreatedCode(
    { format, text, renderOptions: { eclevel: 'Q', quietZone: false } },
    { id, at }
  );
}

describe('editorRoute', () => {
  it('reads each way into the Editor', () => {
    expect(editorRoute({ type: 'wifi' })).toEqual({ kind: 'type', type: 'wifi' });
    expect(editorRoute({ format: 'ean13' })).toEqual({ kind: 'format', format: 'ean13' });
    expect(editorRoute({ id: 'c1' })).toEqual({ kind: 'edit', id: 'c1' });
    expect(editorRoute({ id: 'c1', copy: '1' })).toEqual({ kind: 'duplicate', id: 'c1' });
  });

  it('prefers an id, then a format, then a type', () => {
    expect(editorRoute({ id: 'c1', format: 'qr', type: 'text' })).toEqual({
      kind: 'edit',
      id: 'c1',
    });
    expect(editorRoute({ format: 'qr', type: 'text' })).toEqual({ kind: 'format', format: 'qr' });
  });

  it('takes the first of repeated params', () => {
    expect(editorRoute({ type: ['link', 'text'] })).toEqual({ kind: 'type', type: 'link' });
  });

  it('refuses unknown types, unknown formats and formats that cannot be created', () => {
    expect(editorRoute({})).toEqual({ kind: 'invalid' });
    expect(editorRoute({ type: 'boarding-pass' })).toEqual({ kind: 'invalid' });
    expect(editorRoute({ format: 'nope' })).toEqual({ kind: 'invalid' });
    // QR Code Model 1 can be scanned but not created.
    const scanOnly = FORMATS.find((f) => !f.creatable)!;
    expect(editorRoute({ format: scanOnly.id })).toEqual({ kind: 'invalid' });
  });

  it('round-trips through editorParams', () => {
    for (const route of [
      { kind: 'type', type: 'gs1' },
      { kind: 'format', format: 'gs1-datamatrix' },
      { kind: 'edit', id: 'abc' },
      { kind: 'duplicate', id: 'abc' },
    ] as const) {
      expect(editorRoute(editorParams(route))).toEqual(route);
    }
  });
});

describe('duplicateEditor', () => {
  it('starts a new code with the stored code’s content and options', () => {
    const code = { ...created('c1', WIFI, 'qr', NOW.getTime()), name: 'Guest Wi-Fi' };
    const s = duplicateEditor(code, { now: NOW });
    expect(s.mode).toBe('new');
    expect(s.sourceId).toBeNull();
    expect(s.type).toBe('wifi');
    expect(s.fields.ssid).toBe('Hollow Oak Guest');
    expect(s.fields.password).toBe('sourdough-starter');
    expect(s.options.eclevel).toBe('Q');
    expect(s.options.quietZone).toBe(false);
    expect(s.name).toBe('Guest Wi-Fi');
    expect(editorTitle(s)).toBe('Wi-Fi network');
    expect(saveActions(s)).toEqual(['save']);
    const req = saveRequest(s, 'save');
    expect(req.ok && req.kind === 'save' && req.id).toBe(undefined);
  });

  it('turns a scanned code into a new created one', () => {
    const scanned: Code = {
      id: 'scan1',
      kind: 'scanned',
      ...scannedCodeFields(WIFI_SCAN, NOW),
      name: null,
      notes: '',
      starred: false,
      renderOptions: null,
      copiedFromId: null,
      identity: 'x',
      scanCount: 1,
      lastScannedAt: NOW.getTime(),
      lastUsedAt: NOW.getTime(),
      createdAt: NOW.getTime(),
      updatedAt: NOW.getTime(),
    };
    const s = duplicateEditor(scanned, { now: NOW });
    expect(s.mode).toBe('new');
    expect(saveActions(s)).toEqual(['save']);
  });
});

describe('recentCreated', () => {
  const t = NOW.getTime();
  const codes: Code[] = [
    created('old', 'Gym membership 004211', 'code128', t - 3_600_000),
    created('new', WIFI, 'qr', t),
    { ...created('edited', '4006381333931', 'ean13', t - 7_200_000), updatedAt: t + 60_000 },
    { ...created('scan', WIFI, 'qr', t + 120_000), kind: 'scanned' },
  ];

  it('lists created codes, latest saved first', () => {
    expect(recentCreated(codes).map((c) => c.id)).toEqual(['edited', 'new', 'old']);
  });

  it('keeps to the limit', () => {
    expect(recentCreated(codes, 2).map((c) => c.id)).toEqual(['edited', 'new']);
  });

  it('does not reorder its input', () => {
    recentCreated(codes);
    expect(codes[0].id).toBe('old');
  });
});

describe('pickerSections', () => {
  it('lists Common first, then every category in order', () => {
    const sections = pickerSections();
    expect(sections.map((s) => s.title)).toEqual([
      'Common',
      '2D',
      'Stacked',
      'Retail & books',
      'GS1',
      'Industrial',
      'Postal',
      'Pharma & health',
    ]);
    const common = sections[0];
    expect(common.common).toBe(true);
    expect(common.rows[0]).toMatchObject({
      name: 'QR Code',
      use: 'Links, Wi-Fi, contacts, up to ~3 KB',
      scan: true,
      create: true,
      selectable: true,
    });
    expect(common.rows.find((r) => r.format.id === 'ean13')?.name).toBe('EAN-13 / UPC-A');
    // Every format appears once across the categories.
    const listed = sections.slice(1).flatMap((s) => s.rows.map((r) => r.format.id));
    expect(listed).toHaveLength(FORMATS.length);
    expect(new Set(listed).size).toBe(FORMATS.length);
  });

  it('marks each row with what it can do, as the registry says', () => {
    const rows = pickerSections().flatMap((s) => s.rows);
    const byId = (id: string) => rows.find((r) => r.format.id === id && r.use === undefined)!;
    expect(byId('qr')).toMatchObject({ scan: true, create: true });
    expect(byId('dotcode')).toMatchObject({ scan: true, create: true });
    expect(byId('code11')).toMatchObject({ scan: false, create: true });
    const scanOnly = FORMATS.find((f) => !f.creatable)!;
    expect(byId(scanOnly.id)).toMatchObject({ scan: true, create: false, selectable: false });
    const mailmark = getFormat('mailmark')!;
    expect(byId('mailmark')).toMatchObject({
      scan: mailmark.scannable,
      create: mailmark.creatable,
    });
  });

  it('follows the switch', () => {
    const scanAndCreate = pickerSections({ filter: 'scan-and-create' }).flatMap((s) => s.rows);
    expect(scanAndCreate.every((r) => r.scan && r.create)).toBe(true);
    const createOnly = pickerSections({ filter: 'create-only' }).flatMap((s) => s.rows);
    expect(createOnly.length).toBeGreaterThan(0);
    expect(createOnly.every((r) => !r.scan && r.create)).toBe(true);
  });

  it('drops Common and empty categories while searching', () => {
    const sections = pickerSections({ query: 'databar' });
    expect(sections.map((s) => s.title)).toEqual(['GS1']);
    expect(sections[0].rows.every((r) => /DataBar/.test(r.name))).toBe(true);
    expect(pickerSections({ query: 'zzzz' })).toEqual([]);
  });

  it('lists only the formats that can carry the Editor’s data when picking', () => {
    let s = newEditor('product', { quietZone: true });
    s = setField(s, 'number', '4006381333931');
    const allowed = formatChoices(s).map((f) => f.id);
    const rows = pickerSections({ allowed }).flatMap((x) => x.rows);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => allowed.includes(r.format.id))).toBe(true);
    expect(rows.some((r) => r.format.id === 'ean13')).toBe(true);
    // A 13-digit product number does not fit EAN-8.
    expect(rows.some((r) => r.format.id === 'ean8')).toBe(false);
    // Whatever is picked there is a format the editor takes.
    expect(setFormat(s, 'code128').format).toBe('code128');
  });

  it('lists GS1 formats for GS1 element strings', () => {
    let s = newEditor('gs1');
    s = setField(s, 'gtin', '09506000134352');
    s = setField(s, 'expiry', '271231');
    s = setField(s, 'batch', 'A1B2C3');
    const allowed = new Set(formatChoices(s).map((f) => f.id));
    expect(allowed.has('gs1-128')).toBe(true);
    expect(allowed.has('gs1-datamatrix')).toBe(true);
    expect(pickerFormats({ allowed }).every((f) => allowed.has(f.id))).toBe(true);
  });
});

describe('counts and the format strip', () => {
  it('counts every format, or the ones the switch keeps', () => {
    expect(pickerCount()).toBe(FORMATS.length);
    expect(pickerCount({ filter: 'create-only' })).toBe(
      FORMATS.filter((f) => f.creatable && !f.scannable).length
    );
    expect(pickerCount({ allowed: ['qr', 'datamatrix'] })).toBe(2);
  });

  it('starts with the common formats that can be created', () => {
    const ids = startFormats().map((f) => f.id);
    expect(ids[0]).toBe('qr');
    expect(ids).toHaveLength(6);
    expect(startFormats().every((f) => f.creatable && f.common)).toBe(true);
  });
});

describe('codes made in the Editor scan back', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const zxing = require('zxing-wasm/reader') as typeof import('zxing-wasm/reader');

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const wasm = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
    await zxing.prepareZXingModule({ overrides: { wasmBinary: wasm }, fireImmediately: true });
  });

  async function read(state: ReturnType<typeof newEditor>) {
    const png = codePng(renderInput(state));
    if (!png.ok) throw new Error(png.message);
    const [result] = await zxing.readBarcodes(png.png, { tryHarder: true });
    return result;
  }

  it('reads a Wi-Fi QR Code at EC Q', async () => {
    let s = newEditor('wifi');
    s = setField(s, 'ssid', 'Hollow Oak Guest');
    s = setField(s, 'password', 'sourdough-starter');
    s = setErrorCorrection(s, 'Q');
    const r = await read(s);
    expect(r.format).toBe('QRCode');
    expect(r.text).toBe('WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;');
    expect(r.ecLevel).toBe('Q');
  });

  it('reads an EAN-13 product number', async () => {
    const s = setField(newEditorForFormat('ean13'), 'number', '4006381333931');
    const r = await read(s);
    expect(r.format).toBe('EAN13');
    expect(r.text).toBe('4006381333931');
  });

  it('reads a navy GS1 DataMatrix with its element strings', async () => {
    let s = newEditorForFormat('gs1-datamatrix');
    s = setField(s, 'gtin', '09506000134352');
    s = setField(s, 'expiry', '271231');
    s = setField(s, 'batch', 'A1B2C3');
    s = setColors(s, '1B2A4A', 'FFFFFF');
    const r = await read(s);
    expect(r.format).toBe('DataMatrix');
    expect(r.contentType).toBe('GS1');
    expect(r.text).toBe('(01)09506000134352(17)271231(10)A1B2C3');
  });
});
