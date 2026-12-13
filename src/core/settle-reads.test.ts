import type { ScanResult } from './scan-result';
import { eanAddOn, needsAddOnPass, settleReads } from './settle-reads';
import { scanResult } from './test-fixtures';

type Quad = ScanResult['position'];

const quad = (x0: number, y0: number, x1: number, y1: number): Quad => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

const ean = (text: string, lineCount: number, position: Quad, extra: object = {}) =>
  scanResult({
    format: 'EAN13',
    symbology: 'EANUPC',
    symbologyIdentifier: Object.keys(extra).length ? ']E3' : ']E0',
    text,
    lineCount,
    position,
    extra: extra as Record<string, unknown>,
  });

// Geometry from a photographed paperback (ISBN 1-57145-244-3, price add-on 90000): the main
// symbol spans x 60–505, the add-on sits to its right, and zxing also returned a wrong EAN-13
// from a single scan line across the main bars.
const BOOK = quad(60, 880, 505, 1185);
const BOOK_WITH_ADD_ON = quad(60, 880, 730, 1185);
const SINGLE_LINE = quad(52, 1027, 505, 1027);

describe('settleReads', () => {
  it('drops a wrong read hiding inside a better-supported one (the paperback photo)', () => {
    const real = ean('9781571452443', 41, BOOK);
    const phantom = ean('8782371452443', 2, SINGLE_LINE);
    expect(settleReads([real, phantom])).toEqual([real]);
    expect(settleReads([phantom, real])).toEqual([real]);
  });

  it('keeps the read with the add-on over the same code without it', () => {
    const bare = ean('9781571452443', 120, BOOK);
    const withAddOn = ean('9781571452443 90000', 64, BOOK_WITH_ADD_ON, { EanAddOn: '90000' });
    expect(settleReads([bare, withAddOn])).toEqual([withAddOn]);
    // Also when the text still has zxing's unseparated form.
    const raw = { ...withAddOn, text: '978157145244390000' };
    expect(settleReads([raw, bare])).toEqual([raw]);
  });

  it('removes all three when a photo gives the bare code, the add-on and a phantom', () => {
    const bare = ean('9781571452443', 120, BOOK);
    const withAddOn = ean('9781571452443 90000', 64, BOOK_WITH_ADD_ON, { EanAddOn: '90000' });
    const phantom = ean('8782371452443', 2, SINGLE_LINE);
    expect(settleReads([bare, phantom, withAddOn])).toEqual([withAddOn]);
  });

  it('keeps separate codes side by side on a shelf', () => {
    const left = ean('9780306406157', 30, quad(0, 0, 300, 150));
    const right = ean('9781571452443', 30, quad(420, 0, 720, 150));
    expect(settleReads([left, right])).toEqual([left, right]);
  });

  it('keeps both reads when neither has more support', () => {
    const a = ean('9781571452443', 3, BOOK);
    const b = ean('8782371452443', 3, BOOK);
    expect(settleReads([a, b])).toEqual([a, b]);
  });

  it('never drops matrix codes, even printed over a barcode', () => {
    const qr = scanResult({
      format: 'QRCode',
      text: 'https://example.com',
      lineCount: 0,
      position: quad(100, 900, 300, 1100),
    });
    const book = ean('9781571452443', 41, BOOK);
    expect(settleReads([qr, book])).toEqual([qr, book]);
  });

  it('leaves results from older readers without a line count alone', () => {
    const a = scanResult({ format: 'EAN13', text: '9781571452443', position: BOOK });
    const b = scanResult({ format: 'EAN13', text: '8782371452443', position: BOOK });
    expect(settleReads([a, b])).toEqual([a, b]);
  });
});

describe('needsAddOnPass', () => {
  it('asks for a second look at books and periodicals read without their add-on', () => {
    expect(needsAddOnPass([ean('9780062936066', 89, BOOK)])).toBe(true);
    expect(needsAddOnPass([ean('9771234567003', 40, BOOK)])).toBe(true);
    expect(
      needsAddOnPass([ean('9780062936066 53200', 2, BOOK_WITH_ADD_ON, { EanAddOn: '53200' })])
    ).toBe(false);
    // Groceries rarely carry an add-on: no second pass for them.
    expect(needsAddOnPass([ean('4006381333931', 60, BOOK)])).toBe(false);
  });
});

describe('eanAddOn', () => {
  it('reads the add-on zxing reports in extra', () => {
    expect(eanAddOn({ extra: { EanAddOn: '90000' } })).toBe('90000');
    expect(eanAddOn({ extra: {} })).toBe('');
  });
});
