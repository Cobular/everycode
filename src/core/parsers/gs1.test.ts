import { AI_TABLE, matchAi } from './gs1-ais';
import {
  GS,
  gs1Content,
  gs1Value,
  gs1Year,
  isDigitalLink,
  parseDigitalLink,
  parseGs1,
  parseGs1Hri,
  parseGs1Raw,
  parseGtin,
  toGs1Hri,
  toGs1Raw,
  withCheckDigit,
} from './gs1';
import { isGs1Payload, parseContent } from './index';
import type { ParsedContent } from './types';

const NOW = new Date('2026-11-30T12:00:00Z');
const labelled = (p: ParsedContent | null) =>
  (p?.fields ?? []).map((f) => [f.label, f.value, f.note]);

describe('GS1 element strings', () => {
  it('reads the human-readable form with dates, decimals and spans', () => {
    const text = '(01)09521234543213(17)261231(10)ABC123(3103)000123';
    const data = parseGs1Hri(text, NOW)!;
    expect(labelled(gs1Content(data))).toEqual([
      ['GTIN (01)', '09521234543213', undefined],
      ['Expiry date (17)', '31 Dec 2026', undefined],
      ['Batch/lot (10)', 'ABC123', undefined],
      ['Net weight (kg) (3103)', '0.123 kg', undefined],
    ]);
    expect(gs1Content(data).label).toBe('Product');
    const keys = data.spans.list
      .filter((s) => s.role === 'key')
      .map((s) => text.slice(s.start, s.end));
    expect(keys).toEqual(['01', '17', '10', '3103']);
  });

  it('reads the raw form zxing reports, with GS separators and symbology prefixes', () => {
    // zxing-wasm, GS1 DataMatrix sample from bwip-js, text mode Plain.
    const raw = `01095212345432131712050810ABCD1234${GS}4109501101020917`;
    const data = parseGs1Raw(raw, NOW)!;
    expect(data.elements.map((e) => [e.ai, e.value])).toEqual([
      ['01', '09521234543213'],
      ['17', '8 May 2012'],
      ['10', 'ABCD1234'],
      ['410', '9501101020917'],
    ]);
    expect(data.spans.list.some((s) => s.role === 'punct' && raw[s.start] === GS)).toBe(true);
    expect(parseGs1Raw(`]C1${GS}00095287654321012346`, NOW)?.elements[0].ai).toBe('00');
    expect(
      parseGs1Raw('0109521234543213310300012310ABC123', NOW)?.elements.map((e) => e.ai)
    ).toEqual(['01', '3103', '10']);
  });

  it('formats prices, currencies, month-only dates and flags problems', () => {
    const data = parseGs1Hri('(3922)1299(3932)9781299(17)261200(01)09521234543214(99)ok', NOW)!;
    expect(data.elements.map((e) => [e.value, e.problems])).toEqual([
      ['12.99', []],
      ['EUR 12.99', []],
      ['Dec 2026', []],
      ['09521234543214', ['check digit invalid']],
      ['ok', []],
    ]);
    expect(parseGs1Hri('(17)261332', NOW)?.elements[0].problems).toEqual(['invalid date']);
    expect(parseGs1Hri('(01)123', NOW)?.elements[0].problems).toContain('wrong length');
    expect(parseGs1Hri('(30)12A', NOW)?.elements[0].problems).toEqual(['not numeric']);
    expect(parseGs1Hri('(10)' + 'X'.repeat(21), NOW)?.elements[0].problems).toEqual(['too long']);
  });

  it('labels logistics labels and coupons', () => {
    expect(gs1Content(parseGs1Hri('(00)095287654321012346(400)PO-77', NOW)!).label).toBe(
      'Shipping label'
    );
    expect(gs1Content(parseGs1Hri('(8110)106141416543213500110000310123196000', NOW)!).label).toBe(
      'Coupon'
    );
    expect(gs1Content(parseGs1Hri('(400)PO-77', NOW)!).label).toBe('GS1 data');
  });

  it('rejects text that is not an element string', () => {
    expect(parseGs1Hri('hello')).toBeNull();
    expect(parseGs1Hri('(99999)x')).toBeNull();
    expect(parseGs1Hri('x(01)09521234543213')).toBeNull();
    expect(parseGs1Raw('hello')).toBeNull();
    expect(parseGs1Raw('01123')).toBeNull();
    expect(parseGs1Raw(']C1')).toBeNull();
    expect(parseGs1Raw(`0109521234${GS}543213`)).toBeNull();
    expect(parseGs1('0109521234543213')).toBeNull();
    expect(parseGs1('0109521234543213', { allowRaw: true })?.form).toBe('raw');
  });

  it('round-trips between the HRI and raw forms', () => {
    const hri = '(01)09521234543213(10)ABC123(21)S-0042(17)261231';
    const data = parseGs1Hri(hri, NOW)!;
    expect(toGs1Hri(data.elements)).toBe(hri);
    const raw = toGs1Raw(data.elements);
    expect(raw).toBe(`0109521234543213${'10ABC123'}${GS}21S-0042${GS}17261231`);
    expect(parseGs1Raw(raw, NOW)?.elements.map((e) => e.raw)).toEqual(
      data.elements.map((e) => e.raw)
    );
    expect(withCheckDigit('0952123454321')).toBe('09521234543213');
  });

  it('applies the GS1 century window', () => {
    expect(gs1Year(26, NOW)).toBe(2026);
    expect(gs1Year(76, NOW)).toBe(2076);
    expect(gs1Year(77, NOW)).toBe(1977);
    expect(gs1Year(99, NOW)).toBe(1999);
    expect(gs1Year(10, new Date('2095-01-01'))).toBe(2110);
  });

  it('has a prefix-free AI table', () => {
    for (const ai of AI_TABLE.keys()) {
      for (const n of [2, 3]) {
        if (ai.length > n) expect(AI_TABLE.has(ai.slice(0, n))).toBe(false);
      }
    }
    expect(matchAi('3103000123')?.label).toBe('Net weight (kg)');
    expect(matchAi('7003')?.kind).toBe('datetime');
    expect(matchAi('ZZ')).toBeUndefined();
  });
});

describe('GS1 Digital Link', () => {
  it('reads primary key, qualifiers and query attributes', () => {
    const link = 'https://id.gs1.org/01/09521234543213/22/ABC%2D123?99=XYZ-987&17=261231&utm=x';
    const data = parseDigitalLink(link, NOW)!;
    expect(data.elements.map((e) => [e.ai, e.value])).toEqual([
      ['01', '09521234543213'],
      ['22', 'ABC-123'],
      ['99', 'XYZ-987'],
      ['17', '31 Dec 2026'],
    ]);
    const content = gs1Content(data);
    expect(content.label).toBe('GS1 Digital Link');
    expect(content.primaryAction?.target).toBe(link);
    expect(gs1Value(data, '22')).toBe('ABC-123');
    expect(
      parseDigitalLink('https://example.com/shop/gtin/09521234543213/lot/L1')?.elements.map(
        (e) => e.ai
      )
    ).toEqual(['01', '10']);
  });

  it('ignores ordinary links', () => {
    expect(isDigitalLink('https://example.com/menu/today')).toBe(false);
    expect(isDigitalLink('https://example.com/01/notdigits')).toBe(false);
    expect(isDigitalLink('https://example.com/01/09521234543213/zz/1')).toBe(false);
    expect(isDigitalLink('mailto:x@y.z')).toBe(false);
  });
});

describe('bare GTINs', () => {
  it('reads GTIN-8/12/13/14 with valid check digits only', () => {
    expect(parseGtin('96385074')?.elements[0].raw).toBe('00000096385074');
    expect(gs1Content(parseGtin('036000291452')!).fields[0]).toMatchObject({
      label: 'GTIN',
      value: '036000291452',
    });
    expect(parseGtin('5901234123458')).toBeNull();
    expect(parseGtin('12345')).toBeNull();
  });
});

describe('parseContent', () => {
  const type = (text: string, extra: object = {}) =>
    parseContent({ text, now: NOW, ...extra }).type;

  it('dispatches every content type', () => {
    expect(type('WIFI:T:WPA;S:Oak;P:pw;;')).toBe('wifi');
    expect(type('https://example.com/menu')).toBe('url');
    expect(type('BEGIN:VCARD\nFN:Jane\nEND:VCARD')).toBe('vcard');
    expect(type('MECARD:N:Doe,Jane;;')).toBe('mecard');
    expect(type('BEGIN:VEVENT\nSUMMARY:x\nEND:VEVENT')).toBe('vevent');
    expect(type('M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100')).toBe('bcbp');
    expect(type('tel:+15555550123')).toBe('tel');
    expect(type('geo:1,2')).toBe('geo');
    expect(type('SMSTO:+1555:hi')).toBe('sms');
    expect(type('mailto:a@b.co')).toBe('email');
    expect(type('otpauth://totp/x?secret=ABC')).toBe('otpauth');
    expect(type('BCD\n002\n1\nSCT\n\nName\nBE72000000001616\nEUR1\n\n\n\n')).toBe('epc');
    expect(type('(01)09521234543213(10)ABC')).toBe('gs1');
    expect(type('https://id.gs1.org/01/09521234543213')).toBe('gs1');
    expect(type('ISBN 978-0-306-40615-7')).toBe('isbn');
    expect(type('Just some text')).toBe('text');
  });

  it('uses the reader’s GS1 signal for raw element strings', () => {
    expect(type('0109521234543213', { contentType: 'GS1' })).toBe('gs1');
    expect(type('0109521234543213', { symbologyIdentifier: ']C1' })).toBe('gs1');
    expect(type('0109521234543213', { format: 'gs1-128' })).toBe('gs1');
    expect(type('0109521234543213', { format: 'code128' })).toBe('text');
    expect(isGs1Payload({ text: '', contentType: 'gs1' })).toBe(true);
  });

  it('reads a scanned add-on beside a book or product number', () => {
    const book = parseContent({ text: '9781571452443 90000', format: 'isbn', now: NOW });
    expect(book.type).toBe('isbn');
    expect(book.fields.find((f) => f.key === 'addOn')?.value).toBe('90000');
    const product = parseContent({ text: '4006381333931 12', format: 'ean13', now: NOW });
    expect(product.type).toBe('gs1');
    expect(product.fields.find((f) => f.key === 'addOn')?.value).toBe('12');
    expect(type('4006381333931 12', { format: 'code128' })).toBe('text');
  });

  it('reads digits by format: books, GTINs, or plain text', () => {
    expect(type('9780306406157', { format: 'ean13' })).toBe('isbn');
    expect(type('9780306406157', { format: 'isbn' })).toBe('isbn');
    expect(parseContent({ text: '5901234123457', format: 'ean13' }).label).toBe('Product');
    expect(type('5901234123457')).toBe('gs1');
    expect(type('5901234123457', { format: 'code128' })).toBe('text');
    expect(type('1234-5678')).toBe('text');
    expect(type('0317-8471')).toBe('isbn');
  });

  it('labels binary content', () => {
    expect(parseContent({ text: 'ÿþ\u0000', contentType: 'Binary' }).label).toBe('Binary data');
    expect(parseContent({ text: 'plain' }).label).toBe('Text');
  });
});
