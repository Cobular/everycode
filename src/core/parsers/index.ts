/**
 * Content parsing: `parseContent` tries each content-type parser in turn and falls back to
 * plain text. Every parser is pure and returns fields plus highlight spans over the raw text.
 */
import { aamvaContent } from './aamva';
import { bcbpContent } from './bcbp';
import { mecardContent, vcardContent } from './contact';
import { veventContent } from './event';
import { gs1Content, parseDigitalLink, parseGs1Hri, parseGs1Raw, parseGtin } from './gs1';
import { bookNumberContent, parseBookNumber } from './isbn';
import { epcContent, swissQrContent } from './payments';
import type { ParsedContent, ParseInput } from './types';
import { emailContent, geoContent, otpauthContent, smsContent, telContent } from './uris';
import { urlContent } from './url';
import { wifiContent } from './wifi';

export * from './types';
export * from './aamva';
export * from './bcbp';
export * from './contact';
export * from './event';
export * from './gs1';
export * from './gs1-ais';
export * from './isbn';
export * from './payments';
export * from './places';
export * from './uris';
export * from './url';
export * from './wifi';

/** Formats whose plain digits are a GTIN (EAN/UPC, ITF-14) or a book number. */
const RETAIL_FORMATS = new Set([
  'ean13',
  'ean8',
  'upca',
  'upce',
  'isbn',
  'issn',
  'ismn',
  'itf14',
  'ean14',
]);

const GS1_FORMATS = new Set([
  'gs1-128',
  'ean14',
  'sscc18',
  'databar-omni',
  'databar-truncated',
  'databar-stacked',
  'databar-stacked-omni',
  'databar-limited',
  'databar-expanded',
  'databar-expanded-stacked',
  'gs1-datamatrix',
  'gs1-qr',
  'gs1-dotcode',
  'gs1-composite',
  'gs1-coupon',
]);

const GS1_SYMBOLOGY_IDS = /^\](C1|d2|Q3|e0|J1)$/;

/** True when the reader or the format says the payload is a GS1 element string. */
export function isGs1Payload(input: ParseInput): boolean {
  return (
    (input.contentType ?? '').toLowerCase() === 'gs1' ||
    GS1_SYMBOLOGY_IDS.test(input.symbologyIdentifier ?? '') ||
    GS1_FORMATS.has(input.format ?? '')
  );
}

export function textContent(text: string, contentType?: string): ParsedContent {
  const binary = (contentType ?? '').toLowerCase() === 'binary';
  return { type: 'text', label: binary ? 'Binary data' : 'Text', fields: [], spans: [] };
}

/** Adds the EAN-2/EAN-5 add-on printed beside a product code (price, issue number). */
function withAddOn(content: ParsedContent, addOn: string): ParsedContent {
  return {
    ...content,
    fields: [...content.fields, { key: 'addOn', label: 'Add-on', value: addOn }],
  };
}

/**
 * Parses a payload into typed fields. Tries, in order: payload formats with an unambiguous
 * header (boarding pass, AAMVA, payment slips, Wi-Fi, contacts, events), URI schemes, GS1 data,
 * product and book numbers, links, bare email addresses, then plain text.
 */
export function parseContent(input: ParseInput): ParsedContent {
  const { text } = input;
  const now = input.now ?? new Date();
  const gs1 = isGs1Payload(input);
  if (gs1) {
    const data = parseGs1Hri(text, now) ?? parseGs1Raw(text, now);
    if (data) return gs1Content(data);
  }
  const attempts: (() => ParsedContent | null)[] = [
    () => bcbpContent(text, now),
    () => aamvaContent(text),
    () => swissQrContent(text),
    () => epcContent(text),
    () => wifiContent(text),
    () => vcardContent(text),
    () => veventContent(text),
    () => mecardContent(text),
    () => emailContent(text),
    () => smsContent(text),
    () => telContent(text),
    () => geoContent(text),
    () => otpauthContent(text),
    () => {
      const data = parseGs1Hri(text, now) ?? parseDigitalLink(text, now);
      return data ? gs1Content(data) : null;
    },
    () => {
      const t = text.trim();
      // A product number, with the 2- or 5-digit add-on some carry ("9781571452443 90000").
      const product = /^(\d{8,14})(?: (\d{2}|\d{5}))?$/.exec(t);
      if (product) {
        const retail = !input.format || RETAIL_FORMATS.has(input.format);
        if (!retail) return null;
        const book = /^97[789]\d{10}$/.test(product[1]) ? bookNumberContent(t) : null;
        if (book) return book;
        const gtin = parseGtin(product[1], now);
        if (!gtin) return null;
        const content = gs1Content(gtin);
        return product[2] ? withAddOn(content, product[2]) : content;
      }
      const book = parseBookNumber(t);
      if (!book) return null;
      return /^(ISBN|ISSN|ISMN)/i.test(t) || book.valid ? bookNumberContent(t) : null;
    },
    () => urlContent(text),
  ];
  for (const attempt of attempts) {
    const result = attempt();
    if (result) return result;
  }
  return textContent(text, input.contentType);
}
