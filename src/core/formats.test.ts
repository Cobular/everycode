/**
 * @jest-environment node
 */
import { JACKALOPE_FORMATS } from '../../modules/zxing/src/web/jackalope';
import { utf8Encode } from './bytes';
import {
  bwipEncoding,
  canonicalZxingName,
  checkInput,
  code39Basic,
  commonFormats,
  encodedText,
  expandUpce,
  filterFormats,
  fitOptions,
  FORMATS,
  formatIdForScan,
  formatName,
  formatsByCategory,
  formatsForBytes,
  formatsForPayload,
  formatsInCategory,
  getFormat,
  isHibc,
  normalizeInput,
  resolveFormat,
  RMQR_VERSIONS,
  storedContentType,
  zxingFormatsFor,
} from './formats';
import { initTestReaders, readPng } from './test-reader';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const bwip = require('bwip-js/node') as typeof import('bwip-js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const zxing = require('zxing-wasm/reader') as typeof import('zxing-wasm/reader');

const canRender = (options: Record<string, unknown>) => {
  try {
    bwip.toSVG(options as unknown as Parameters<typeof bwip.toSVG>[0]);
    return true;
  } catch {
    return false;
  }
};

const fmt = (id: string) => {
  const f = getFormat(id);
  if (!f) throw new Error(`no format ${id}`);
  return f;
};

describe('the registry', () => {
  it('has every format on the Format picker, by category', () => {
    expect(FORMATS).toHaveLength(96);
    expect(new Set(FORMATS.map((f) => f.id)).size).toBe(96);
    expect(formatsByCategory().map((g) => [g.title, g.formats.length])).toEqual([
      ['2D', 19],
      ['Stacked', 3],
      ['Retail & books', 11],
      ['GS1', 14],
      ['Industrial', 26],
      ['Postal', 11],
      ['Pharma & health', 12],
    ]);
    expect(FORMATS.filter((f) => f.scannable)).toHaveLength(68);
    expect(FORMATS.filter((f) => f.creatable)).toHaveLength(94);
    expect(formatsInCategory('stacked').map((f) => f.id)).toEqual([
      'codablock-f',
      'code16k',
      'code49',
    ]);
  });

  it('lists the Common formats in order with their uses', () => {
    expect(commonFormats().map((f) => f.common?.name ?? f.name)).toEqual([
      'QR Code',
      'Data Matrix',
      'Aztec',
      'PDF417',
      'Code 128',
      'EAN-13 / UPC-A',
      'Codabar',
      'GS1 DataBar Expanded',
      'Micro QR',
      'rMQR',
      'MaxiCode',
      'DotCode',
      'Han Xin',
      'USPS Intelligent Mail',
    ]);
    expect(fmt('qr').common?.use).toBe('Links, Wi-Fi, contacts, up to ~3 KB');
  });

  it('uses bwip-js encoder ids that exist in the installed bwip-js', () => {
    const bcids = new Set(bwip.symbolList.map((s) => s.bcid));
    for (const f of FORMATS) {
      expect(f.creatable).toBe(f.bcid !== null);
      if (f.bcid) expect(bcids).toContain(f.bcid);
      for (const v of Object.values(f.variants ?? {})) expect(bcids).toContain(v);
    }
  });

  it('uses format names that the installed zxing-wasm or Jackalope know', () => {
    const own = Object.keys(JACKALOPE_FORMATS);
    const readable = new Set<string>([...zxing.READABLE_BARCODE_FORMATS, ...own]);
    expect(readable.size).toBe(zxing.READABLE_BARCODE_FORMATS.length + own.length);
    for (const name of own) expect(canonicalZxingName(name)).toBe(name);
    for (const f of FORMATS) {
      if (f.scannable) expect(readable).toContain(f.zxing);
      else expect(f.zxing).toBeNull();
    }
  });

  it('renders every creatable format’s example with bwip-js', () => {
    for (const f of FORMATS.filter((x) => x.creatable)) {
      expect([f.id, checkInput(f, f.input.example)]).toEqual([f.id, { ok: true }]);
      expect([f.id, fitOptions(f, f.input.example, canRender) !== null]).toEqual([f.id, true]);
    }
  });

  it('picks the smallest rMQR version that fits', () => {
    expect(RMQR_VERSIONS).toHaveLength(32);
    expect(RMQR_VERSIONS.slice(0, 2)).toEqual(['R11x27', 'R7x43']);
    const rmqr = fmt('rmqr');
    expect(fitOptions(rmqr, '1234', canRender)?.version).toBe('R11x27');
    const long = fitOptions(rmqr, 'https://everycode.cobular.com/l/ABCDEFGHIJ', canRender)?.version;
    expect(RMQR_VERSIONS.indexOf(long as string)).toBeGreaterThan(5);
    expect(fitOptions(rmqr, 'x'.repeat(400), canRender)).toBeNull();
    expect(fitOptions(rmqr, '1234', canRender, { version: 'R17x139' })?.version).toBe('R17x139');
    expect(fitOptions(fmt('qr-model1'), 'x', canRender)).toBeNull();
  });

  it('filters and searches like the Format picker', () => {
    expect(filterFormats('', 'create-only')).toHaveLength(28);
    expect(filterFormats('', 'scan-and-create')).toHaveLength(66);
    expect(filterFormats('upc').map((f) => f.id)).toEqual(['ean13', 'upca', 'upce']);
    expect(filterFormats('HIBC', 'create-only').map((f) => f.id)).toEqual(['hibc-codablock-f']);
    expect(zxingFormatsFor(['qr', 'gs1-qr', 'ean13', 'dotcode', 'code11', 'nope'])).toEqual([
      'QRCode',
      'EAN13',
      'DotCode',
    ]);
    expect(formatName('zxing:OtherBarcode')).toBe('OtherBarcode');
    expect(formatName('upca')).toBe('UPC-A');
  });
});

describe('resolveFormat', () => {
  const r = (format: string, text: string, extra: object = {}) =>
    resolveFormat({ format, text, ...extra })?.id;

  it('maps EAN-13 reports to UPC-A, ISBN, ISSN and ISMN', () => {
    expect(r('EAN13', '0036000291452')).toBe('upca');
    expect(r('EAN-13', '036000291452')).toBe('upca');
    expect(r('UPC-A', '036000291452')).toBe('upca');
    expect(r('UPCA', '0036000291452')).toBe('upca');
    expect(r('EAN13', '9780306406157')).toBe('isbn');
    expect(r('ISBN', '9780306406157')).toBe('isbn');
    expect(r('EAN13', '9770317847001')).toBe('issn');
    expect(r('EAN13', '9790260532113')).toBe('ismn');
    expect(r('EAN13', '5901234123457')).toBe('ean13');
    expect(r('EANUPC', '96385074')).toBe('ean8');
    expect(r('EAN_8', '96385074')).toBe('ean8');
    expect(r('UPCE', '0012345000065')).toBe('upce');
    expect(r('EAN5', '52495')).toBe('ean5');
    // With an add-on (price, issue), which says nothing about the main symbol.
    expect(r('EAN13', '9781571452443 90000')).toBe('isbn');
    expect(r('EAN13', '9771234567003 05')).toBe('issn');
    expect(r('EAN13', '0036000291452 12')).toBe('upca');
    expect(r('EAN13', '5901234123457 12345')).toBe('ean13');
    expect(r('EAN2', '05')).toBe('ean2');
  });

  it('maps Code 128 GS1 content to GS1-128, EAN-14 and SSCC-18', () => {
    const gs1 = { contentType: 'GS1', symbologyIdentifier: ']C1' };
    expect(r('Code128', '0109521234543213', gs1)).toBe('ean14');
    expect(r('Code128', '(00)095287654321012346', gs1)).toBe('sscc18');
    expect(r('Code128', '0109521234543213310300012310ABC123', gs1)).toBe('gs1-128');
    expect(r('Code128', '+A999BJC5D6E71.')).toBe('hibc-code128');
    expect(r('Code128', 'Count01234567!')).toBe('code128');
  });

  it('maps QR, Data Matrix, Aztec and PDF417 variants', () => {
    expect(r('QRCode', '0109521234543213', { symbologyIdentifier: ']Q3' })).toBe('gs1-qr');
    expect(r('QRCodeModel2', 'SPC\r\n0200\r\n1\r\n')).toBe('swiss-qr');
    expect(r('QR_CODE', 'https://id.gs1.org/01/09521234543213')).toBe('gs1-digital-link');
    expect(r('QRCode', '+A999BJC5D6E71.')).toBe('hibc-qr');
    expect(r('QRCode', 'hello')).toBe('qr');
    expect(r('QRCodeModel1', 'x')).toBe('qr-model1');
    expect(r('MicroQRCode', '12345')).toBe('micro-qr');
    expect(r('rMQRCode', 'ABC')).toBe('rmqr');
    expect(r('DataMatrix', '0109521234543213', { contentType: 'GS1' })).toBe('gs1-datamatrix');
    expect(r('DataMatrix', '+A999BJC5D6E71.')).toBe('hibc-datamatrix');
    expect(r('DataMatrix', '1234', { version: '8x18' })).toBe('datamatrix-rect');
    expect(r('DATA_MATRIX', '1234', { version: '8x96' })).toBe('datamatrix-dmre');
    expect(r('DataMatrix', '1234', { version: '18x18' })).toBe('datamatrix');
    expect(r('Aztec', '025', { symbologyIdentifier: ']zC' })).toBe('aztec-rune');
    expect(r('AztecRune', '025')).toBe('aztec-rune');
    expect(r('Aztec', '+A999BJC5D6E71.')).toBe('hibc-aztec');
    expect(r('Aztec', 'ticket')).toBe('aztec');
    expect(r('CompactPDF417', 'x')).toBe('pdf417-compact');
    expect(r('PDF417', '+A999BJC5D6E71.')).toBe('hibc-pdf417');
    expect(r('MicroPDF417', '+A999BJC5D6E71.')).toBe('hibc-micropdf417');
    expect(r('MicroPDF417', 'x')).toBe('micropdf417');
    expect(r('MaxiCode', 'x')).toBe('maxicode');
  });

  it('maps linear variants by content', () => {
    expect(r('Code39Ext', 'a999BJC5D6E71.')).toBe('hibc-code39');
    expect(r('Code39', '-12345678')).toBe('pzn');
    expect(r('PZN', '-12345678')).toBe('pzn');
    expect(r('Code32', 'A012345676')).toBe('code32');
    expect(r('Code39', '1M8GDM9AXKP042788')).toBe('vin');
    expect(r('Code39Std', 'THIS IS CODE 39')).toBe('code39');
    expect(r('Code39Ext', 'Code39 Ext!')).toBe('code39-ext');
    expect(r('Code93', 'THIS IS CODE 93')).toBe('code93');
    expect(r('Code93', 'Code93 Ext!')).toBe('code93-ext');
    expect(r('ITF', '15400141288763')).toBe('itf14');
    expect(r('ITF14', '15400141288763')).toBe('itf14');
    expect(r('ITF', '21348075016401')).toBe('leitcode');
    expect(r('ITF', '563102430313')).toBe('identcode');
    expect(r('ITF', '2401234567')).toBe('itf');
    expect(r('Codabar', 'A0123456789B')).toBe('codabar');
    expect(r('Telepen', 'ABCDEF')).toBe('telepen');
    expect(r('TelepenNumeric', '01234567')).toBe('telepen-numeric');
    expect(r('DXFilmEdge', '1-2')).toBe('dx-film-edge');
    expect(r('USPSIMb', '01234567094987654321')).toBe('usps-imb');
    expect(r('RM4SCC', 'LE28HS9Z')).toBe('royalmail');
  });

  it('maps DataBar names from every zxing version', () => {
    expect(r('DataBar', '0109521234543213')).toBe('databar-omni');
    expect(r('RSS_14', '0109521234543213')).toBe('databar-omni');
    expect(r('DataBarStk', '0109521234543213')).toBe('databar-stacked');
    expect(r('DataBarStkOmni', '0124012345678905')).toBe('databar-stacked-omni');
    expect(r('DataBarLimited', '0109521234543213')).toBe('databar-limited');
    expect(r('DATA_BAR_EXPANDED', '01095212345432133103000123')).toBe('databar-expanded');
    expect(r('DataBarExpStk', '01095212345432133103000123')).toBe('databar-expanded-stacked');
    expect(r('DataBarExpStk', '8110106141416543213500110000310123196000')).toBe('gs1-coupon');
  });

  it('keeps unknown formats as zxing:<name>', () => {
    expect(r('OtherBarcode', 'x')).toBeUndefined();
    expect(formatIdForScan({ format: 'OtherBarcode', text: 'x' })).toBe('zxing:OtherBarcode');
    expect(canonicalZxingName('Data Bar Expanded')).toBe('DataBarExp');
    expect(storedContentType('GS1')).toBe('gs1');
    expect(storedContentType('ISO15434')).toBe('iso15434');
    expect(storedContentType('Binary')).toBe('binary');
    expect(storedContentType('Mixed')).toBe('mixed');
    expect(storedContentType('UnknownECI')).toBe('text');
  });

  it('undoes Code 39 Full ASCII to find HIBC data', () => {
    expect(code39Basic('a999BJC5D6E71.')).toBe('+A999BJC5D6E71.');
    expect(code39Basic('Hi! $5/€')).toBe('H+I/A /D5/O€');
    expect(code39Basic('\u0001\u001b;[{\u007f\u0000@`:')).toBe('$A%A%F%K%P%T%U%V%W/Z');
    expect(isHibc('+A999BJC5D6E71.')).toBe(true);
    expect(isHibc('+A999BJC5D6E71X')).toBe(false);
  });
});

describe('input rules', () => {
  const problem = (id: string, text: string) => {
    const c = checkInput(fmt(id), text);
    return c.ok ? 'ok' : c.problem;
  };

  it('checks characters, lengths, check digits, capacity and syntax', () => {
    expect(problem('ean13', '590123412345')).toBe('ok');
    expect(problem('ean13', '5901234123457')).toBe('ok');
    expect(problem('ean13', '5901234123458')).toBe('check-digit');
    expect(problem('ean13', '59012341234')).toBe('length');
    expect(problem('ean13', '59012341234A')).toBe('characters');
    expect(problem('ean13', '')).toBe('empty');
    expect(problem('upce', '01234565')).toBe('ok');
    expect(problem('upce', '01234566')).toBe('check-digit');
    expect(problem('code39', 'lower')).toBe('characters');
    expect(problem('itf', '123')).toBe('length');
    expect(problem('micro-qr', '1'.repeat(36))).toBe('capacity');
    expect(problem('micro-qr', 'ÄÖÜÄÖÜÄÖ')).toBe('capacity');
    expect(problem('qr-model1', 'x')).toBe('not-creatable');
    expect(problem('ean14', '(01)09521234543213(10)A')).toBe('syntax');
    expect(problem('gs1-coupon', '(01)09521234543213')).toBe('syntax');
    expect(problem('gs1-128', '(01)09521234543214')).toBe('syntax');
    expect(problem('gs1-128', '0109521234543213')).toBe('syntax');
    expect(problem('gs1-composite', '(01)09521234543213')).toBe('syntax');
    expect(problem('gs1-digital-link', 'https://example.com')).toBe('syntax');
    expect(problem('swiss-qr', 'SPC')).toBe('syntax');
    expect(problem('isbn', '9780306406157')).toBe('ok');
    expect(problem('isbn', '0-306-40615-2')).toBe('ok');
    expect(problem('isbn', '0-306-40615-3')).toBe('check-digit');
    expect(problem('issn', '0317-8471')).toBe('ok');
    expect(problem('issn', '0317-8472')).toBe('check-digit');
    expect(problem('ismn', 'M-2306-7118-7')).toBe('ok');
    expect(problem('ismn', '979-0-2605-3211-4')).toBe('check-digit');
    expect(problem('pzn', '12345679')).toBe('check-digit');
    expect(problem('code32', '012345679')).toBe('check-digit');
    expect(problem('leitcode', '21348075016402')).toBe('check-digit');
    expect(problem('vin', '1M8GDM9AXKP04278O')).toBe('characters');
    expect(problem('telepen-numeric', '123')).toBe('length');
    expect(problem('channelcode', '12345678')).toBe('length');
  });

  it('lists the formats that can carry a payload', () => {
    const ean = formatsForPayload('5901234123457').map((f) => f.id);
    expect(ean).toEqual(expect.arrayContaining(['ean13', 'qr', 'code128', 'datamatrix', 'code39']));
    expect(ean).not.toContain('upca');
    const gs1 = formatsForPayload('(01)09521234543213').map((f) => f.id);
    expect(gs1).toEqual(
      expect.arrayContaining(['ean14', 'gs1-128', 'databar-omni', 'gs1-datamatrix'])
    );
    expect(gs1).not.toContain('sscc18');
    const wifi = formatsForPayload('WIFI:T:WPA;S:Oak;P:pw;;').map((f) => f.id);
    expect(wifi).toEqual(expect.arrayContaining(['qr', 'aztec', 'pdf417', 'code128']));
    expect(wifi).not.toContain('micro-qr');
    const binary = formatsForBytes(Uint8Array.from([0xff, 0xfe, 0x00, 0x01]));
    expect(binary.every((f) => f.input.charset === 'any')).toBe(true);
    expect(binary.map((f) => f.id)).toContain('qr');
    expect(formatsForBytes(utf8Encode('12345')).map((f) => f.id)).toContain('postnet');
  });

  it('tidies input and prepares bwip-js text', () => {
    expect(normalizeInput(fmt('code39'), ' abc-1 ')).toBe('ABC-1');
    expect(normalizeInput(fmt('codabar'), '40156')).toBe('A40156B');
    expect(normalizeInput(fmt('codabar'), 'a40156b')).toBe('A40156B');
    expect(normalizeInput(fmt('issn'), '03178471')).toBe('0317-8471');
    expect(normalizeInput(fmt('ean13'), '590 1234 12345')).toBe('590123412345');
    expect(normalizeInput(fmt('qr'), ' keep ')).toBe(' keep ');
    expect(bwipEncoding(fmt('isbn'), '9780306406157')).toEqual({
      bcid: 'ean13',
      text: '9780306406157',
    });
    expect(bwipEncoding(fmt('isbn'), '030640615X')).toEqual({
      bcid: 'ean13',
      text: '978030640615',
    });
    expect(bwipEncoding(fmt('isbn'), '978-0-306-40615-7')).toEqual({
      bcid: 'isbn',
      text: '978-0-306-40615-7',
    });
    expect(bwipEncoding(fmt('isbn'), '9781571452443 90000')).toEqual({
      bcid: 'ean13',
      text: '9781571452443 90000',
    });
    expect(canRender({ ...bwipEncoding(fmt('isbn'), '9781571452443 90000') })).toBe(true);
    expect(bwipEncoding(fmt('qr-model1'), 'x')).toBeNull();
    expect(canRender({ ...bwipEncoding(fmt('isbn'), '9780306406157') })).toBe(true);
  });

  it('knows the text a reader will decode', () => {
    expect(encodedText(fmt('gs1-128'), '(01)09521234543213(10)AB(21)7')).toBe(
      '0109521234543213' + '10AB\u001d217'
    );
    expect(encodedText(fmt('ean13'), '590123412345')).toBe('5901234123457');
    expect(encodedText(fmt('ean13'), '5901234123457')).toBe('5901234123457');
    expect(encodedText(fmt('upce'), '0123456')).toBe('01234565');
    expect(encodedText(fmt('leitcode'), '2134807501640')).toBe('21348075016401');
    expect(encodedText(fmt('isbn'), '978-0-306-40615-7')).toBe('9780306406157');
    expect(encodedText(fmt('isbn'), '0-306-40615-2')).toBe('9780306406157');
    expect(encodedText(fmt('isbn'), '978-0-306-40615')).toBe('9780306406157');
    expect(encodedText(fmt('issn'), '0317-8471 00')).toBe('9770317847001');
    expect(encodedText(fmt('ismn'), 'M-2306-7118-7')).toBe('9790230671187');
    expect(encodedText(fmt('ismn'), '979-0-2605-3211')).toBe('9790260532113');
    expect(encodedText(fmt('hibc-code128'), 'A999BJC5D6E71')).toBe('+A999BJC5D6E71.');
    expect(encodedText(fmt('logmars'), 'LOGMARS123')).toBe('LOGMARS123P');
    expect(encodedText(fmt('qr'), 'hello')).toBe('hello');
    expect(expandUpce('01234565')).toBe('012345000065');
    expect(expandUpce('0123453')).toBe('012300000453'.slice(0, 11) + expandUpce('0123453')[11]);
  });
});

describe('round trip: bwip-js → reader → resolveFormat', () => {
  // Formats a reader cannot tell apart from a sibling.
  const READS_AS: Record<string, string> = {
    'aztec-compact': 'aztec',
    'pdf417-compact': 'pdf417',
    'databar-truncated': 'databar-omni',
    'databar-stacked-omni': 'databar-stacked',
    logmars: 'code39',
  };

  beforeAll(initTestReaders);

  const scannable = FORMATS.filter((f) => f.scannable && f.creatable);

  it.each(scannable.map((f) => [f.id, f] as const))('%s', async (id, f) => {
    const options = fitOptions(f, f.input.example, canRender, {
      scale: 3,
      paddingwidth: 10,
      paddingheight: 10,
      backgroundcolor: 'FFFFFF',
      ...(id === 'datamatrix-dmre' ? { version: '8x96' } : {}),
    })!;
    const png = await (bwip as unknown as { toBuffer: (o: unknown) => Promise<Buffer> }).toBuffer(
      options
    );
    const result = await readPng(new Uint8Array(png), f.zxing);
    if (!result) throw new Error(`${id} was not read`);
    const scan = {
      format: result.format,
      text: result.text,
      contentType: result.contentType as never,
      symbologyIdentifier: result.symbologyIdentifier,
      version: result.version,
    };
    const resolved = resolveFormat(scan)?.id;
    expect(resolved).toBe(READS_AS[id] ?? id);
    if (resolved === id) {
      // A created code stores encodedText as its bytes; a scan of it must carry the same bytes.
      const decoded = Buffer.from(result.bytes).toString('utf8');
      const expected = encodedText(f, f.input.example);
      if (id === 'upca') expect(decoded).toBe(`0${expected}`);
      else if (id === 'upce') expect(decoded).toBe(`0${expandUpce(expected)}`);
      else if (id === 'hibc-code39') expect(code39Basic(decoded)).toBe(expected);
      else expect(decoded).toBe(expected);
    }
  });
});
