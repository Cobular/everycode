/**
 * @jest-environment node
 */
import { readContent, type EncodingSpan } from '../content';

const eci = (number: number, start = 0): EncodingSpan => ({ eci: number, start, explicit: true });
const implied = (number: number): EncodingSpan => ({ eci: number, start: 0, explicit: false });

const content = (hex: string, spans: EncodingSpan[] = [], isGs1 = false) =>
  readContent({
    bytes: new Uint8Array(Buffer.from(hex.replace(/ /g, ''), 'hex')),
    spans,
    isGs1,
    identifier: ']J0',
    identifierWithEci: ']J3',
  });
const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex');

it('decodes each run of bytes in its own encoding', () => {
  // ISO 8859-7 α, then Shift JIS 日本.
  const r = content('e1 93fa967b', [eci(9), eci(20, 1)]);
  expect(r).toMatchObject({ text: 'α日本', contentType: 'Text', hasECI: true });
  expect(Buffer.from(r.bytesECI).toString('latin1')).toBe(
    ']J3\\000009\xe1\\000020\x93\xfa\x96\x7b'
  );
});

it.each([
  [2, '81', 'ü'],
  [3, 'fc', 'ü'],
  [4, 'b3', 'ł'],
  [7, 'd6', 'ж'],
  [22, 'e6', 'ж'],
  [25, '6c49', '汉'],
  [26, 'e6b189', '汉'],
  [28, 'ba7e', '漢'],
  [30, 'c7d1', '한'],
  [32, 'baba', '汉'],
])('knows ECI %i', (number, bytes, text) => {
  expect(content(bytes, [eci(number)]).text).toBe(text);
});

it('treats an encoding the symbology implies as no ECI', () => {
  const r = content('baba', [implied(32)]);
  expect(r).toMatchObject({ text: '汉', hasECI: false, contentType: 'Text' });
  expect(Buffer.from(r.bytesECI).toString('hex')).toBe(hex(']J0') + 'baba');
});

it('doubles backslashes only when there are ECIs', () => {
  expect(Buffer.from(content(hex('a\\b')).bytesECI).toString()).toBe(']J0a\\b');
  expect(Buffer.from(content(hex('a\\b'), [eci(3)]).bytesECI).toString()).toBe(']J3\\000003a\\\\b');
});

it('names control characters in binary content, as zxing does', () => {
  expect(content(hex('A\x1dB\x00'))).toMatchObject({ text: 'A<GS>B<NUL>', contentType: 'Binary' });
  expect(content('ff00', [implied(899)])).toMatchObject({
    text: 'ÿ<NUL>',
    contentType: 'Binary',
  });
  expect(content(hex('one\ttwo\r\n'))).toMatchObject({
    text: 'one\ttwo\r\n',
    contentType: 'Text',
  });
});

it('writes GS1 data with brackets, or escaped when it does not parse', () => {
  const gs1 = (text: string) => content(hex(text), [], true);
  expect(gs1('0109521234543213' + '10ABC\x1d21XYZ')).toMatchObject({
    text: '(01)09521234543213(10)ABC(21)XYZ',
    contentType: 'GS1',
  });
  expect(gs1('0109\x1d').text).toBe('0109<GS>');
});

it('recognises ISO 15434 messages', () => {
  const r = content(hex('[)>\x1e06\x1d1P12345\x1dSABC\x1e\x04'));
  expect(r).toMatchObject({ contentType: 'ISO15434', text: '[)>␞06␝1P12345␝SABC␞␄' });
});

it('gives no text for an ECI it cannot place', () => {
  expect(content('41', [eci(900)])).toMatchObject({ text: '', contentType: 'UnknownECI' });
});
