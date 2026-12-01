import {
  asciiColumn,
  binaryBytesPerRow,
  binaryRows,
  bytesEqual,
  controlGlyph,
  fromBase64,
  fromHex,
  hexLayout,
  hexRows,
  hexRowWidth,
  highlightSegments,
  isValidUtf8,
  latin1Decode,
  latin1Encode,
  toBase64,
  toHex,
  utf8Decode,
  utf8Encode,
  visibleText,
} from './bytes';

const WIFI = 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;';
const GS1_RAW = '0109521234543213\u001d10ABC123';

describe('UTF-8', () => {
  it('round-trips ASCII, Latin, CJK and astral text', () => {
    for (const s of [WIFI, 'Grüße ✓', '汉信码', 'emoji 🎫 ticket', '']) {
      expect(utf8Decode(utf8Encode(s))).toBe(s);
    }
  });

  it('encodes to the same bytes zxing reports', () => {
    // From a real QR scan via zxing-wasm: "Grüße ✓".
    expect(toHex(utf8Encode('Grüße ✓'), '')).toBe('4772C3BCC39F6520E29C93');
  });

  it('replaces invalid sequences and lone surrogates', () => {
    expect(utf8Decode(Uint8Array.from([0xff, 0xfe, 0x00, 0x01]))).toBe('��\u0000\u0001');
    expect(utf8Decode(Uint8Array.from([0xe2, 0x9c]))).toBe('�');
    expect(utf8Decode(Uint8Array.from([0xc0, 0x80]))).toBe('��');
    expect(utf8Decode(Uint8Array.from([0xe0, 0x80, 0x80]))).toBe('�');
    expect(utf8Decode(Uint8Array.from([0xed, 0xa0, 0x80]))).toBe('�');
    expect(utf8Encode('\ud800x')).toEqual(utf8Encode('�x'));
    expect(utf8Encode('\udc00')).toEqual(utf8Encode('�'));
  });

  it('tells valid UTF-8 from binary', () => {
    expect(isValidUtf8(utf8Encode('Grüße'))).toBe(true);
    expect(isValidUtf8(Uint8Array.from([0xff, 0xfe, 0x00, 0x01, 0x68, 0xc8]))).toBe(false);
    expect(isValidUtf8(utf8Encode('�'))).toBe(true);
  });

  it('decodes and encodes Latin-1', () => {
    const bytes = Uint8Array.from([0xff, 0xfe, 0x00, 0x01, 0x68, 0xc8]);
    expect(latin1Decode(bytes)).toBe('ÿþ\u0000\u0001hÈ');
    expect(latin1Encode('ÿþ\u0000\u0001hÈ')).toEqual(bytes);
    expect(latin1Encode('✓')).toEqual(Uint8Array.from([0x3f]));
  });
});

describe('hex', () => {
  it('formats and parses', () => {
    expect(toHex(Uint8Array.from([0, 15, 255]))).toBe('00 0F FF');
    expect(fromHex('00 0f:FF-10')).toEqual(Uint8Array.from([0, 15, 255, 16]));
    expect(() => fromHex('abc')).toThrow('Invalid hex');
    expect(() => fromHex('zz')).toThrow('Invalid hex');
  });

  it('builds 16-byte rows with offset, padded hex and ASCII', () => {
    const rows = hexRows(utf8Encode(WIFI), 16);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual({
      offset: '0000',
      hex: '57 49 46 49 3A 54 3A 57 50 41 3B 53 3A 48 6F 6C',
      ascii: 'WIFI:T:WPA;S:Hol',
    });
    const last = rows[3];
    expect(last.offset).toBe('0030');
    expect(last.hex).toHaveLength(47);
    expect(last.hex.trimEnd()).toBe('72 3B 48 3A 66 61 6C 73 65 3B 3B');
    expect(last.ascii).toBe('r;H:false;;');
  });

  it('builds 8-byte rows and shows non-printables as ·', () => {
    const rows = hexRows(utf8Encode(GS1_RAW), 8);
    expect(rows.map((r) => r.ascii)).toEqual(['01095212', '34543213', '·10ABC12', '3']);
    expect(rows[3].hex).toBe('33'.padEnd(23, ' '));
    expect(asciiColumn(Uint8Array.from([0x7f, 0x80, 0x20]))).toBe('·· ');
  });

  it('widens the offset for payloads over 64 KiB', () => {
    const rows = hexRows(new Uint8Array(0x10010), 16);
    expect(rows[rows.length - 1].offset).toBe('10000');
    expect(hexRowWidth(16, 0x10010)).toBe(hexRowWidth(16) + 1);
  });

  it('chooses 16 bytes per row only when the whole row fits', () => {
    expect(hexRowWidth(16)).toBe(4 + 2 + 47 + 2 + 16);
    expect(hexRowWidth(8)).toBe(4 + 2 + 23 + 2 + 8);
    expect(hexLayout(80)).toEqual({ perRow: 16, scroll: false });
    expect(hexLayout(71)).toEqual({ perRow: 16, scroll: false });
    expect(hexLayout(70)).toEqual({ perRow: 8, scroll: false });
    expect(hexLayout(39)).toEqual({ perRow: 8, scroll: false });
    expect(hexLayout(38)).toEqual({ perRow: 8, scroll: true });
  });
});

describe('Base64', () => {
  it('round-trips every padding case', () => {
    for (const s of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar', WIFI]) {
      const bytes = utf8Encode(s);
      expect(fromBase64(toBase64(bytes))).toEqual(bytes);
    }
    expect(toBase64(utf8Encode('foobar'))).toBe('Zm9vYmFy');
    expect(toBase64(utf8Encode('fooba'))).toBe('Zm9vYmE=');
    expect(toBase64(utf8Encode('foob'))).toBe('Zm9vYg==');
  });

  it('matches the platform encoder on binary', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it('accepts URL-safe input and rejects garbage', () => {
    expect(fromBase64('-_8')).toEqual(Uint8Array.from([0xfb, 0xff]));
    expect(() => fromBase64('a')).toThrow('Invalid Base64');
    expect(() => fromBase64('ab$c')).toThrow('Invalid Base64');
  });
});

describe('binary', () => {
  it('shows each byte as eight bits', () => {
    const rows = binaryRows(utf8Encode('WIFI:'), 3);
    expect(rows).toEqual([
      { offset: '0000', bits: '01010111 01001001 01000110' },
      { offset: '0003', bits: '01001001 00111010' },
    ]);
    expect(binaryRows(utf8Encode('WIFI'))).toHaveLength(1);
  });

  it('fits as many bytes per row as the width allows', () => {
    expect(binaryBytesPerRow(4 + 2 + 26)).toBe(3);
    expect(binaryBytesPerRow(10)).toBe(1);
  });
});

describe('hidden characters', () => {
  it('maps controls to Control Pictures and newlines to ↵', () => {
    expect(controlGlyph('\u001d')).toBe('␝');
    expect(controlGlyph('\u0000')).toBe('␀');
    expect(controlGlyph('\r')).toBe('␍');
    expect(controlGlyph('\t')).toBe('␉');
    expect(controlGlyph('\u007f')).toBe('␡');
    expect(controlGlyph('\n')).toBe('↵');
    expect(controlGlyph(' ')).toBe('⍽');
    expect(controlGlyph('​')).toBe('·');
    expect(controlGlyph('\u0085')).toBe('·');
    expect(controlGlyph('a')).toBeNull();
  });

  it('makes a GS1 string and a CRLF payload visible', () => {
    expect(visibleText(GS1_RAW)).toBe('0109521234543213␝10ABC123');
    expect(visibleText('SPC\r\n0200\r\n1')).toBe('SPC␍↵\n0200␍↵\n1');
  });

  it('splits highlighted text into segments with visible controls', () => {
    const text = 'WIFI:S:Oak;P:pw;;';
    const segs = highlightSegments(text, [
      { start: 0, end: 5, role: 'key' },
      { start: 5, end: 7, role: 'key' },
      { start: 7, end: 10, role: 'value' },
      { start: 10, end: 11, role: 'punct' },
      { start: 13, end: 15, role: 'value', secret: true },
    ]);
    expect(segs.map((s) => [s.text, s.role, s.secret])).toEqual([
      ['WIFI:S:', 'key', false],
      ['Oak', 'value', false],
      [';', 'punct', false],
      ['P:', 'plain', false],
      ['pw', 'value', true],
      [';;', 'plain', false],
    ]);
  });

  it('keeps line breaks after ↵ and marks controls', () => {
    const segs = highlightSegments('A\r\nB\u001dC 🎫', []);
    expect(segs.map((s) => s.text).join('')).toBe('A␍↵\nB␝C 🎫');
    expect(segs.filter((s) => s.control).map((s) => s.text)).toEqual(['␍', '↵', '␝']);
  });

  it('compares bytes', () => {
    expect(bytesEqual(Uint8Array.from([1, 2]), Uint8Array.from([1, 2]))).toBe(true);
    expect(bytesEqual(Uint8Array.from([1, 2]), Uint8Array.from([1, 3]))).toBe(false);
    expect(bytesEqual(Uint8Array.from([1]), Uint8Array.from([1, 3]))).toBe(false);
  });
});
