// What zxing-cpp's Content class does, for the codes Jackalope finds on web: turns a
// symbol's bytes and encodings into text, a content type and ECI bytes. The native app calls
// zxing's class itself (cpp/JackalopeBridge.cpp); the two must agree.
import { isValidUtf8, latin1Decode, latin1Encode } from '../../../../src/core/bytes';
import { parseGs1Raw, toGs1Hri } from '../../../../src/core/parsers/gs1';
import type { ContentType } from '../../../../src/core/scan-result';

/** From byte `start` on, the text is in the encoding with this ECI number. */
export interface EncodingSpan {
  eci: number;
  start: number;
  /** False when the symbology implies the encoding and the symbol holds no ECI. */
  explicit: boolean;
}

export interface ContentInput {
  bytes: Uint8Array;
  spans: readonly EncodingSpan[];
  isGs1: boolean;
  /** The symbology identifier for content without and with ECIs, e.g. "]J0" and "]J3". */
  identifier: string;
  identifierWithEci: string;
}

export interface Content {
  text: string;
  contentType: ContentType;
  hasECI: boolean;
  bytesECI: Uint8Array;
}

/** TextDecoder labels by ECI number. Latin-1, ASCII and code page 437 are handled apart. */
const LABELS: Record<number, string> = {
  4: 'iso-8859-2',
  5: 'iso-8859-3',
  6: 'iso-8859-4',
  7: 'iso-8859-5',
  8: 'iso-8859-6',
  9: 'iso-8859-7',
  10: 'iso-8859-8',
  11: 'windows-1254',
  12: 'iso-8859-10',
  13: 'windows-874',
  15: 'iso-8859-13',
  16: 'iso-8859-14',
  17: 'iso-8859-15',
  18: 'iso-8859-16',
  20: 'shift_jis',
  21: 'windows-1250',
  22: 'windows-1251',
  23: 'windows-1252',
  24: 'windows-1256',
  25: 'utf-16be',
  26: 'utf-8',
  28: 'big5',
  29: 'gbk',
  30: 'euc-kr',
  32: 'gb18030',
  33: 'utf-16le',
};

/** Code page 437 from 0x80 on. */
const CP437 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐' +
  '└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';

const isText = (eci: number) => eci >= 0 && eci <= 170;

function decode(bytes: Uint8Array, eci: number): string {
  if (eci === 0 || eci === 2) {
    return Array.from(bytes, (b) => (b < 0x80 ? String.fromCharCode(b) : CP437[b - 0x80])).join('');
  }
  const label = LABELS[eci];
  return label ? new TextDecoder(label, { ignoreBOM: true }).decode(bytes) : latin1Decode(bytes);
}

const CONTROL_NAMES =
  'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US'.split(
    ' '
  );

/** zxing's EscapeNonGraphical: "<GS>" for control characters, "<U+A0>" for the invisible rest. */
function escapeInvisible(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < 32) out += `<${CONTROL_NAMES[code]}>`;
    else if (code === 127) out += '<DEL>';
    else if (code < 128 || (code !== 0xfffd && !/[\p{C}\p{Z}]/u.test(ch))) out += ch;
    else
      out += `<U+${code
        .toString(16)
        .toUpperCase()
        .padStart(code < 256 ? 2 : 4, '0')}>`;
  }
  return out;
}

/** "[)>" and a record separator, then a two-digit format number. */
const isIso15434 = (bytes: Uint8Array) =>
  bytes.length > 6 && /^\[\)>\x1e\d\d/.test(latin1Decode(bytes.subarray(0, 6)));

export function readContent(input: ContentInput): Content {
  const { bytes, isGs1 } = input;
  const hasECI = input.spans.some((s) => s.explicit);
  // Once a symbol holds an ECI, only ECIs count; what comes before the first is Latin-1.
  const spans = input.spans.filter((s) => s.explicit || !hasECI);
  const blocks: { eci: number; explicit: boolean; bytes: Uint8Array }[] = [];
  const first = spans[0]?.start ?? bytes.length;
  if (first > 0) {
    const head = bytes.subarray(0, first);
    const guess = hasECI || !isValidUtf8(head) ? 3 : 26;
    blocks.push({ eci: guess, explicit: hasECI, bytes: head });
  }
  spans.forEach((span, i) => {
    const part = bytes.subarray(span.start, spans[i + 1]?.start ?? bytes.length);
    if (part.length > 0) blocks.push({ eci: span.eci, explicit: span.explicit, bytes: part });
  });

  const identifier = latin1Encode(hasECI ? input.identifierWithEci : input.identifier);
  const withEci: number[] = bytes.length > 0 ? [...identifier] : [];
  for (const block of blocks) {
    if (hasECI) withEci.push(...latin1Encode(`\\${String(block.eci).padStart(6, '0')}`));
    for (const b of block.bytes) {
      withEci.push(b);
      // In the ECI protocol a backslash stands for itself only when doubled.
      if (hasECI && b === 0x5c) withEci.push(b);
    }
  }

  const contentType = typeOf(bytes, blocks, isGs1);
  const plain =
    contentType === 'UnknownECI'
      ? ''
      : blocks.map((b) => decode(b.bytes, isText(b.eci) ? b.eci : 899)).join('');
  return {
    text: readable(plain, contentType),
    contentType,
    hasECI,
    bytesECI: Uint8Array.from(withEci),
  };
}

function typeOf(
  bytes: Uint8Array,
  blocks: readonly { eci: number; bytes: Uint8Array }[],
  isGs1: boolean
): ContentType {
  if (bytes.length === 0) return 'Text';
  if (blocks.some((b) => b.eci > 899)) return 'UnknownECI';
  if (isGs1) return 'GS1';
  if (isIso15434(bytes)) return 'ISO15434';
  const binary = blocks.map(
    (b) =>
      !isText(b.eci) ||
      (b.eci > 0 &&
        b.eci < 28 &&
        b.eci !== 25 &&
        b.bytes.some((c) => c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d))
  );
  if (!binary.includes(true)) return 'Text';
  return binary.includes(false) ? 'Mixed' : 'Binary';
}

/** zxing's human-readable text for a content type. */
function readable(plain: string, contentType: ContentType): string {
  switch (contentType) {
    case 'Text':
      return plain;
    case 'GS1': {
      const data = parseGs1Raw(plain);
      return data ? toGs1Hri(data.elements) : escapeInvisible(plain);
    }
    case 'ISO15434':
      // Control characters and spaces as their Unicode pictures.
      return plain.replace(/[\x00-\x20]/g, (c) => String.fromCharCode(0x2400 + c.charCodeAt(0)));
    default:
      return escapeInvisible(plain);
  }
}
