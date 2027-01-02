/**
 * The format registry: every symbology on the Format picker (DESIGN.md, "Format picker"), with
 * its bwip-js encoder, the zxing-cpp format that reads it, and the rules for its input.
 *
 * bwip-js ids (`bcid`) and zxing names were checked against the installed bwip-js 4.11 and
 * zxing-wasm 3.1 (zxing-cpp 3); formats.test.ts renders every creatable format with bwip-js and
 * reads every scannable one back with zxing-wasm or Jackalope.
 */
import { isValidUtf8, utf8Decode, utf8Encode } from './bytes';
import {
  code32CheckDigit,
  deutschePostCheckDigit,
  gs1CheckDigit,
  isGs1Valid,
  isIsbn10Valid,
  isIssnValid,
  isPznValid,
  mod43CheckChar,
} from './checksums';
import { parseDigitalLink, parseGs1Hri, parseGs1Raw, toGs1Raw } from './parsers/gs1';
import { parseSwissQr } from './parsers/payments';
import type { ContentType, ScanResult } from './scan-result';

export type FormatCategory =
  '2d' | 'stacked' | 'retail' | 'gs1' | 'industrial' | 'postal' | 'pharma';

export const FORMAT_CATEGORIES: readonly { id: FormatCategory; title: string }[] = [
  { id: '2d', title: '2D' },
  { id: 'stacked', title: 'Stacked' },
  { id: 'retail', title: 'Retail & books' },
  { id: 'gs1', title: 'GS1' },
  { id: 'industrial', title: 'Industrial' },
  { id: 'postal', title: 'Postal' },
  { id: 'pharma', title: 'Pharma & health' },
];

/** How the symbol is drawn: Show code draws linear and postal codes full width. */
export type SymbolShape = 'matrix' | 'linear' | 'stacked' | 'postal';

export type Charset =
  | 'digits'
  | 'code39'
  | 'ascii'
  | 'latin1'
  | 'any'
  | 'codabar'
  | 'alnum'
  | 'hex'
  | 'code11'
  | 'daft'
  | 'japanpost'
  | 'auspost'
  | 'bc412'
  | 'vin'
  | 'isbn'
  | 'issn'
  | 'ismn';

export const CHARSETS: Record<Charset, { label: string; pattern: RegExp }> = {
  digits: { label: 'Digits', pattern: /^[0-9]*$/ },
  code39: { label: 'A–Z, 0–9, space and - . $ / + %', pattern: /^[0-9A-Z \-.$/+%]*$/ },
  ascii: { label: 'ASCII', pattern: /^[\x00-\x7f]*$/ },
  latin1: { label: 'Latin-1', pattern: /^[\x00-\xff]*$/ },
  any: { label: 'Any text or bytes', pattern: /^[\s\S]*$/ },
  codabar: {
    label: '0–9 and - $ : / . +, between start/stop letters A–D',
    pattern: /^[A-D][0-9\-$:/.+]+[A-D]$/,
  },
  alnum: { label: 'A–Z and 0–9', pattern: /^[0-9A-Z]*$/ },
  hex: { label: '0–9 and A–F', pattern: /^[0-9A-F]*$/ },
  code11: { label: '0–9 and -', pattern: /^[0-9-]*$/ },
  daft: { label: 'D, A, F and T', pattern: /^[DAFT]*$/ },
  japanpost: { label: 'A–Z, 0–9 and -', pattern: /^[0-9A-Z-]*$/ },
  auspost: { label: 'Digits, then optional customer info', pattern: /^[0-9]{10}[0-9A-Za-z #]*$/ },
  bc412: { label: 'A–Z (no O) and 0–9', pattern: /^[0-9A-NP-Z]*$/ },
  vin: { label: 'A–Z (no I, O, Q) and 0–9', pattern: /^[0-9A-HJ-NPR-Z]*$/ },
  isbn: { label: 'ISBN with dashes', pattern: /^[0-9X-]*$/ },
  issn: {
    label: 'ISSN as 0000-0000',
    pattern: /^[0-9]{4}-[0-9]{3}[0-9X]( [0-9]{2})?( [0-9]{2}| [0-9]{5})?$/,
  },
  ismn: { label: 'ISMN with dashes', pattern: /^(979-0|M)-?[0-9-]+$/ },
};

export type CheckAlgorithm =
  'gs1' | 'upce' | 'isbn' | 'issn' | 'ismn' | 'pzn' | 'code32' | 'deutsche-post' | 'vin';

/** Payloads that must parse as a structure rather than just match characters. */
export type Syntax = 'gs1' | 'gs1-composite' | 'digital-link' | 'swissqr';

export interface Capacity {
  /** Maximum digits. */
  numeric: number;
  /** Maximum characters from the QR alphanumeric set (0–9 A–Z space $ % * + - . / :). */
  alphanumeric: number;
  /** Maximum UTF-8 bytes of other text. */
  bytes: number;
}

export interface InputRules {
  charset: Charset;
  /** Characters not counted towards the length (ISBN dashes, ISSN spaces). */
  ignore?: string;
  /** Allowed lengths (after removing `ignore`), as exact values or a range. */
  lengths?: readonly number[] | { min: number; max: number };
  /** The length must be even. */
  even?: boolean;
  /**
   * The check digit: bwip-js appends it when the payload is one shorter than the longest
   * allowed length, and checks it when present.
   */
  checkDigit?: CheckAlgorithm;
  /** Approximate capacity at the default options (measured with bwip-js). */
  capacity?: Capacity;
  syntax?: Syntax;
  /** GS1 payloads: AIs that must appear, or the only AIs allowed. */
  gs1?: { required?: readonly string[]; only?: readonly string[] };
  /** A payload that renders with the default options. */
  example: string;
}

export type BwipOptions = Readonly<Record<string, string | number | boolean>>;

export interface ErrorCorrectionLevel {
  value: string;
  /** "L · 7%". */
  label: string;
}

export interface CommonFormat {
  /** Position in the Common list. */
  rank: number;
  /** One-line use, e.g. "Links, Wi-Fi, contacts, up to ~3 KB". */
  use: string;
  /** Name in the Common list when it differs, e.g. "EAN-13 / UPC-A". */
  name?: string;
}

export interface FormatEntry {
  /** Canonical id, stored as Code.format. Never rename one. */
  id: string;
  /** Display name, e.g. "QR Code". */
  name: string;
  category: FormatCategory;
  shape: SymbolShape;
  /** bwip-js encoder id, or null when bwip-js cannot write it. */
  bcid: string | null;
  /** Default bwip-js options for this format. */
  bwipOptions: BwipOptions;
  /**
   * Format to ask the reader for when scanning, or null when it cannot be read. All are
   * zxing-cpp's names but for the codes Jackalope takes (packages/jackalope).
   */
  zxing: string | null;
  scannable: boolean;
  creatable: boolean;
  common?: CommonFormat;
  input: InputRules;
  /** bwip-js `version` values to try in order, smallest first, when one must be chosen. */
  versions?: readonly string[];
  errorCorrection?: readonly ErrorCorrectionLevel[];
  /** Other bwip-js encoders for this format, keyed by a short label (GS1 Composite). */
  variants?: Readonly<Record<string, string>>;
}

// ---------------------------------------------------------------------------------------------
// Capacities (bwip-js 4.11, default options; bytes measured with non-ASCII text)

const CAP = {
  qr: { numeric: 5596, alphanumeric: 3391, bytes: 2330 },
  microqr: { numeric: 35, alphanumeric: 21, bytes: 14 },
  rmqr: { numeric: 361, alphanumeric: 219, bytes: 150 },
  datamatrix: { numeric: 3116, alphanumeric: 2335, bytes: 1556 },
  dmrect: { numeric: 98, alphanumeric: 72, bytes: 46 },
  dmre: { numeric: 236, alphanumeric: 175, bytes: 116 },
  aztec: { numeric: 3832, alphanumeric: 3067, bytes: 1914 },
  aztecCompact: { numeric: 108, alphanumeric: 88, bytes: 52 },
  pdf417: { numeric: 2713, alphanumeric: 1852, bytes: 1110 },
  micropdf417: { numeric: 366, alphanumeric: 250, bytes: 150 },
  maxicode: { numeric: 138, alphanumeric: 93, bytes: 60 },
  dotcode: { numeric: 2000, alphanumeric: 2000, bytes: 2000 },
  hanxin: { numeric: 6522, alphanumeric: 2717, bytes: 2716 },
  codeone: { numeric: 3550, alphanumeric: 2218, bytes: 1478 },
  ultracode: { numeric: 252, alphanumeric: 252, bytes: 252 },
  codablockf: { numeric: 700, alphanumeric: 350, bytes: 174 },
  code16k: { numeric: 154, alphanumeric: 77, bytes: 74 },
  code49: { numeric: 81, alphanumeric: 49, bytes: 25 },
} satisfies Record<string, Capacity>;

/** A practical maximum for linear symbols: longer ones do not scan reliably. */
const LINEAR_MAX = 80;

const QR_EC: readonly ErrorCorrectionLevel[] = [
  { value: 'L', label: 'L · 7%' },
  { value: 'M', label: 'M · 15%' },
  { value: 'Q', label: 'Q · 25%' },
  { value: 'H', label: 'H · 30%' },
];

/** rMQR versions (ISO/IEC 23941), smallest area first. */
export const RMQR_VERSIONS: readonly string[] = [7, 9, 11, 13, 15, 17]
  .flatMap((h) => [27, 43, 59, 77, 99, 139].map((w) => ({ h, w })))
  .filter(({ h, w }) => !(w === 27 && (h === 7 || h === 9 || h === 15 || h === 17)))
  .sort((a, b) => a.h * a.w - b.h * b.w || a.h - b.h)
  .map(({ h, w }) => `R${h}x${w}`);

// ---------------------------------------------------------------------------------------------
// The registry

type Def = Omit<FormatEntry, 'bwipOptions' | 'scannable' | 'creatable'> & {
  bwipOptions?: BwipOptions;
  /** 'S' scan and create, 'C' create only, 'R' scan only (the design's pills). */
  pills: 'S' | 'C' | 'R';
};

const linear = (
  charset: Charset,
  example: string,
  extra: Partial<InputRules> = {}
): InputRules => ({
  charset,
  lengths: { min: 1, max: LINEAR_MAX },
  example,
  ...extra,
});

const matrix = (
  capacity: Capacity,
  example: string,
  extra: Partial<InputRules> = {}
): InputRules => ({
  charset: 'any',
  capacity,
  example,
  ...extra,
});

const gs1Input = (example: string, gs1?: InputRules['gs1'], capacity?: Capacity): InputRules => ({
  charset: 'ascii',
  syntax: 'gs1',
  example,
  ...(gs1 ? { gs1 } : {}),
  ...(capacity ? { capacity } : {}),
});

const hibc = (example = 'A999BJC5D6E71'): InputRules => ({
  charset: 'code39',
  lengths: { min: 1, max: 70 },
  example,
});

const DEFS: Def[] = [
  // 2D -------------------------------------------------------------------------------------
  {
    id: 'qr',
    name: 'QR Code',
    category: '2d',
    shape: 'matrix',
    bcid: 'qrcode',
    bwipOptions: { eclevel: 'M' },
    zxing: 'QRCode',
    pills: 'S',
    common: { rank: 1, use: 'Links, Wi-Fi, contacts, up to ~3 KB' },
    input: matrix(CAP.qr, 'https://everycode.cobular.com'),
    errorCorrection: QR_EC,
  },
  {
    id: 'qr-model1',
    name: 'QR Code Model 1',
    category: '2d',
    shape: 'matrix',
    bcid: null,
    zxing: 'QRCodeModel1',
    pills: 'R',
    input: matrix(CAP.qr, ''),
  },
  {
    id: 'micro-qr',
    name: 'Micro QR',
    category: '2d',
    shape: 'matrix',
    bcid: 'microqrcode',
    zxing: 'MicroQRCode',
    pills: 'S',
    common: { rank: 9, use: 'Very small parts' },
    input: matrix(CAP.microqr, '01234567'),
    errorCorrection: QR_EC.slice(0, 3),
  },
  {
    id: 'rmqr',
    name: 'rMQR (rectangular Micro QR)',
    category: '2d',
    shape: 'matrix',
    bcid: 'rectangularmicroqrcode',
    bwipOptions: { version: 'R7x59' },
    zxing: 'RMQRCode',
    pills: 'S',
    common: { rank: 10, use: 'Rectangular QR for narrow labels', name: 'rMQR' },
    input: matrix(CAP.rmqr, 'LOT A123'),
    versions: RMQR_VERSIONS,
    errorCorrection: [QR_EC[1], QR_EC[3]],
  },
  {
    id: 'swiss-qr',
    name: 'Swiss QR bill',
    category: '2d',
    shape: 'matrix',
    bcid: 'swissqrcode',
    zxing: 'QRCode',
    pills: 'S',
    input: matrix(
      CAP.qr,
      'SPC\r\n0200\r\n1\r\nCH4431999123000889012\r\nS\r\nRobert Schneider AG\r\nRue du Lac\r\n1268\r\n2501\r\nBiel\r\nCH\r\n\r\n\r\n\r\n\r\n\r\n\r\n\r\n1949.75\r\nCHF\r\nS\r\nPia-Maria Rutschmann-Schnyder\r\nGrosse Marktgasse\r\n28\r\n9400\r\nRorschach\r\nCH\r\nQRR\r\n210000000003139471430009017\r\nOrder of 15 June 2020\r\nEPD',
      { syntax: 'swissqr' }
    ),
  },
  {
    id: 'datamatrix',
    name: 'Data Matrix',
    category: '2d',
    shape: 'matrix',
    bcid: 'datamatrix',
    zxing: 'DataMatrix',
    pills: 'S',
    common: { rank: 2, use: 'Parts marking, pharma, GS1' },
    input: matrix(CAP.datamatrix, 'SN 4711-0815'),
  },
  {
    id: 'datamatrix-rect',
    name: 'Data Matrix rectangular',
    category: '2d',
    shape: 'matrix',
    bcid: 'datamatrixrectangular',
    zxing: 'DataMatrix',
    pills: 'S',
    input: matrix(CAP.dmrect, 'SN 4711-0815'),
  },
  {
    id: 'datamatrix-dmre',
    name: 'Data Matrix DMRE',
    category: '2d',
    shape: 'matrix',
    bcid: 'datamatrixrectangularextension',
    zxing: 'DataMatrix',
    pills: 'S',
    input: matrix(CAP.dmre, 'SN 4711-0815'),
  },
  {
    id: 'aztec',
    name: 'Aztec',
    category: '2d',
    shape: 'matrix',
    bcid: 'azteccode',
    zxing: 'AztecCode',
    pills: 'S',
    common: { rank: 3, use: 'Tickets and boarding passes' },
    input: matrix(CAP.aztec, 'https://everycode.cobular.com'),
  },
  {
    id: 'aztec-compact',
    name: 'Compact Aztec',
    category: '2d',
    shape: 'matrix',
    bcid: 'azteccodecompact',
    zxing: 'AztecCode',
    pills: 'S',
    input: matrix(CAP.aztecCompact, 'TICKET 0042'),
  },
  {
    id: 'aztec-rune',
    name: 'Aztec Rune',
    category: '2d',
    shape: 'matrix',
    bcid: 'aztecrune',
    zxing: 'AztecRune',
    pills: 'S',
    input: { charset: 'digits', lengths: { min: 1, max: 3 }, example: '25' },
  },
  {
    id: 'pdf417',
    name: 'PDF417',
    category: '2d',
    shape: 'stacked',
    bcid: 'pdf417',
    zxing: 'PDF417',
    pills: 'S',
    common: { rank: 4, use: 'IDs, boarding passes, shipping' },
    input: matrix(CAP.pdf417, 'M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100'),
  },
  {
    id: 'pdf417-compact',
    name: 'Compact PDF417',
    category: '2d',
    shape: 'stacked',
    bcid: 'pdf417compact',
    zxing: 'CompactPDF417',
    pills: 'S',
    input: matrix(CAP.pdf417, 'PO 4500012345'),
  },
  {
    id: 'micropdf417',
    name: 'MicroPDF417',
    category: '2d',
    shape: 'stacked',
    bcid: 'micropdf417',
    zxing: 'MicroPDF417',
    pills: 'S',
    input: matrix(CAP.micropdf417, 'PO 4500012345'),
  },
  {
    id: 'maxicode',
    name: 'MaxiCode',
    category: '2d',
    shape: 'matrix',
    bcid: 'maxicode',
    zxing: 'MaxiCode',
    pills: 'S',
    common: { rank: 11, use: 'UPS parcels' },
    input: matrix(CAP.maxicode, 'Parcel 1Z999AA10123456784'),
  },
  {
    id: 'dotcode',
    name: 'DotCode',
    category: '2d',
    shape: 'matrix',
    bcid: 'dotcode',
    zxing: 'DotCode',
    pills: 'S',
    common: { rank: 12, use: 'High-speed printing on cartons' },
    input: matrix(CAP.dotcode, 'BATCH 2026-11-30'),
  },
  {
    id: 'hanxin',
    name: 'Han Xin',
    category: '2d',
    shape: 'matrix',
    bcid: 'hanxin',
    zxing: 'HanXin',
    pills: 'S',
    common: { rank: 13, use: 'Chinese national standard' },
    input: matrix(CAP.hanxin, '汉信码 Han Xin'),
    errorCorrection: [
      { value: 'L1', label: 'L1 · 8%' },
      { value: 'L2', label: 'L2 · 15%' },
      { value: 'L3', label: 'L3 · 23%' },
      { value: 'L4', label: 'L4 · 30%' },
    ],
  },
  {
    id: 'codeone',
    name: 'Code One',
    category: '2d',
    shape: 'matrix',
    bcid: 'codeone',
    zxing: null,
    pills: 'C',
    input: matrix(CAP.codeone, 'Code One'),
  },
  {
    id: 'ultracode',
    name: 'Ultracode',
    category: '2d',
    shape: 'matrix',
    bcid: 'ultracode',
    zxing: null,
    pills: 'C',
    input: matrix(CAP.ultracode, 'Ultracode'),
  },
  // Stacked --------------------------------------------------------------------------------
  {
    id: 'codablock-f',
    name: 'Codablock F',
    category: 'stacked',
    shape: 'stacked',
    bcid: 'codablockf',
    zxing: null,
    pills: 'C',
    input: { charset: 'latin1', capacity: CAP.codablockf, example: 'CODABLOCK F 0123456789' },
  },
  {
    id: 'code16k',
    name: 'Code 16K',
    category: 'stacked',
    shape: 'stacked',
    bcid: 'code16k',
    zxing: null,
    pills: 'C',
    input: { charset: 'latin1', capacity: CAP.code16k, example: 'Abcd-1234567890-wxyZ' },
  },
  {
    id: 'code49',
    name: 'Code 49',
    category: 'stacked',
    shape: 'stacked',
    bcid: 'code49',
    zxing: null,
    pills: 'C',
    input: { charset: 'ascii', capacity: CAP.code49, example: 'MULTIPLE ROWS IN CODE 49' },
  },
  // Retail & books -------------------------------------------------------------------------
  {
    id: 'ean13',
    name: 'EAN-13',
    category: 'retail',
    shape: 'linear',
    bcid: 'ean13',
    bwipOptions: { includetext: true, guardwhitespace: true },
    zxing: 'EAN13',
    pills: 'S',
    common: { rank: 6, use: 'Retail products and books', name: 'EAN-13 / UPC-A' },
    input: { charset: 'digits', lengths: [12, 13], checkDigit: 'gs1', example: '5901234123457' },
  },
  {
    id: 'ean8',
    name: 'EAN-8',
    category: 'retail',
    shape: 'linear',
    bcid: 'ean8',
    bwipOptions: { includetext: true, guardwhitespace: true },
    zxing: 'EAN8',
    pills: 'S',
    input: { charset: 'digits', lengths: [7, 8], checkDigit: 'gs1', example: '96385074' },
  },
  {
    id: 'upca',
    name: 'UPC-A',
    category: 'retail',
    shape: 'linear',
    bcid: 'upca',
    bwipOptions: { includetext: true },
    zxing: 'UPCA',
    pills: 'S',
    input: { charset: 'digits', lengths: [11, 12], checkDigit: 'gs1', example: '036000291452' },
  },
  {
    id: 'upce',
    name: 'UPC-E',
    category: 'retail',
    shape: 'linear',
    bcid: 'upce',
    bwipOptions: { includetext: true },
    zxing: 'UPCE',
    pills: 'S',
    input: { charset: 'digits', lengths: [7, 8], checkDigit: 'upce', example: '01234565' },
  },
  {
    id: 'ean2',
    name: 'EAN-2 add-on',
    category: 'retail',
    shape: 'linear',
    bcid: 'ean2',
    bwipOptions: { includetext: true, guardwhitespace: true },
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: [2], example: '05' },
  },
  {
    id: 'ean5',
    name: 'EAN-5 add-on',
    category: 'retail',
    shape: 'linear',
    bcid: 'ean5',
    bwipOptions: { includetext: true, guardwhitespace: true },
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: [5], example: '52495' },
  },
  {
    id: 'isbn',
    name: 'ISBN',
    category: 'retail',
    shape: 'linear',
    bcid: 'isbn',
    // OCR-B, not bwip-js's OCR-A, for the top line here and in ISSN and ISMN: OCR-A may not
    // be distributed for profit (THIRD_PARTY_NOTICES.md).
    bwipOptions: { includetext: true, guardwhitespace: true, text2font: 'OCR-B' },
    zxing: 'ISBN',
    pills: 'S',
    input: {
      charset: 'isbn',
      ignore: '-',
      lengths: [9, 10, 12, 13],
      checkDigit: 'isbn',
      example: '978-0-306-40615-7',
    },
  },
  {
    id: 'issn',
    name: 'ISSN',
    category: 'retail',
    shape: 'linear',
    bcid: 'issn',
    bwipOptions: { includetext: true, guardwhitespace: true, text2font: 'OCR-B' },
    zxing: 'EAN13',
    pills: 'S',
    input: { charset: 'issn', checkDigit: 'issn', example: '0317-8471 00' },
  },
  {
    id: 'ismn',
    name: 'ISMN',
    category: 'retail',
    shape: 'linear',
    bcid: 'ismn',
    bwipOptions: { includetext: true, guardwhitespace: true, text2font: 'OCR-B' },
    zxing: 'EAN13',
    pills: 'S',
    input: { charset: 'ismn', checkDigit: 'ismn', example: '979-0-2605-3211-3' },
  },
  {
    id: 'ean14',
    name: 'EAN-14',
    category: 'retail',
    shape: 'linear',
    bcid: 'ean14',
    bwipOptions: { includetext: true },
    zxing: 'Code128',
    pills: 'S',
    input: gs1Input('(01)09521234543213', { only: ['01'] }),
  },
  {
    id: 'sscc18',
    name: 'SSCC-18',
    category: 'retail',
    shape: 'linear',
    bcid: 'sscc18',
    bwipOptions: { includetext: true },
    zxing: 'Code128',
    pills: 'S',
    input: gs1Input('(00)095287654321012346', { only: ['00'] }),
  },
  // GS1 ------------------------------------------------------------------------------------
  {
    id: 'gs1-128',
    name: 'GS1-128',
    category: 'gs1',
    shape: 'linear',
    bcid: 'gs1-128',
    bwipOptions: { includetext: true },
    zxing: 'Code128',
    pills: 'S',
    input: gs1Input('(01)09521234543213(17)261231(10)ABC123'),
  },
  {
    id: 'databar-omni',
    name: 'GS1 DataBar Omnidirectional',
    category: 'gs1',
    shape: 'linear',
    bcid: 'databaromni',
    zxing: 'DataBarOmni',
    pills: 'S',
    input: gs1Input('(01)09521234543213', { only: ['01'] }),
  },
  {
    id: 'databar-truncated',
    name: 'GS1 DataBar Truncated',
    category: 'gs1',
    shape: 'linear',
    bcid: 'databartruncated',
    zxing: 'DataBarOmni',
    pills: 'S',
    input: gs1Input('(01)09521234543213', { only: ['01'] }),
  },
  {
    id: 'databar-stacked',
    name: 'GS1 DataBar Stacked',
    category: 'gs1',
    shape: 'stacked',
    bcid: 'databarstacked',
    zxing: 'DataBarStk',
    pills: 'S',
    input: gs1Input('(01)09521234543213', { only: ['01'] }),
  },
  {
    id: 'databar-stacked-omni',
    name: 'GS1 DataBar Stacked Omni',
    category: 'gs1',
    shape: 'stacked',
    bcid: 'databarstackedomni',
    zxing: 'DataBarStkOmni',
    pills: 'S',
    input: gs1Input('(01)24012345678905', { only: ['01'] }),
  },
  {
    id: 'databar-limited',
    name: 'GS1 DataBar Limited',
    category: 'gs1',
    shape: 'linear',
    bcid: 'databarlimited',
    zxing: 'DataBarLtd',
    pills: 'S',
    input: gs1Input('(01)09521234543213', { only: ['01'] }),
  },
  {
    id: 'databar-expanded',
    name: 'GS1 DataBar Expanded',
    category: 'gs1',
    shape: 'linear',
    bcid: 'databarexpanded',
    zxing: 'DataBarExp',
    pills: 'S',
    common: { rank: 8, use: 'Fresh food, coupons' },
    input: gs1Input('(01)09521234543213(3103)000123', undefined, {
      numeric: 74,
      alphanumeric: 41,
      bytes: 41,
    }),
  },
  {
    id: 'databar-expanded-stacked',
    name: 'GS1 DataBar Expanded Stacked',
    category: 'gs1',
    shape: 'stacked',
    bcid: 'databarexpandedstacked',
    bwipOptions: { segments: 4 },
    zxing: 'DataBarExpStk',
    pills: 'S',
    input: gs1Input('(01)09521234543213(3103)000123', undefined, {
      numeric: 74,
      alphanumeric: 41,
      bytes: 41,
    }),
  },
  {
    id: 'gs1-datamatrix',
    name: 'GS1 DataMatrix',
    category: 'gs1',
    shape: 'matrix',
    bcid: 'gs1datamatrix',
    zxing: 'DataMatrix',
    pills: 'S',
    input: gs1Input(
      '(01)09521234543213(17)261231(10)ABCD1234(21)S12345',
      undefined,
      CAP.datamatrix
    ),
  },
  {
    id: 'gs1-qr',
    name: 'GS1 QR Code',
    category: 'gs1',
    shape: 'matrix',
    bcid: 'gs1qrcode',
    zxing: 'QRCode',
    pills: 'S',
    input: gs1Input('(01)09521234543213(8200)https://example.com', undefined, CAP.qr),
    errorCorrection: QR_EC,
  },
  {
    id: 'gs1-digital-link',
    name: 'GS1 Digital Link',
    category: 'gs1',
    shape: 'matrix',
    // A Digital Link is a URL in an ordinary symbol. bwip-js's gs1dl encoders draw the same one,
    // but refuse links with an AI missing from their list, which real labels have.
    bcid: 'qrcode',
    zxing: 'QRCode',
    pills: 'S',
    input: {
      charset: 'ascii',
      syntax: 'digital-link',
      capacity: CAP.qr,
      example: 'https://id.gs1.org/01/09521234543213/10/ABC123?17=261231',
    },
    variants: { 'QR Code': 'qrcode', 'Data Matrix': 'datamatrix' },
  },
  {
    id: 'gs1-dotcode',
    name: 'GS1 DotCode',
    category: 'gs1',
    shape: 'matrix',
    bcid: 'gs1dotcode',
    zxing: 'DotCode',
    pills: 'S',
    input: gs1Input('(01)09521234543213(10)ABC123', undefined, CAP.dotcode),
  },
  {
    id: 'gs1-composite',
    name: 'GS1 Composite (CC-A/B/C)',
    category: 'gs1',
    shape: 'stacked',
    bcid: 'gs1-128composite',
    zxing: null,
    pills: 'C',
    input: {
      charset: 'ascii',
      syntax: 'gs1-composite',
      example: '(01)09521234543213|(10)ABC123(17)261231',
    },
    variants: {
      'GS1-128': 'gs1-128composite',
      'EAN-13': 'ean13composite',
      'EAN-8': 'ean8composite',
      'UPC-A': 'upcacomposite',
      'UPC-E': 'upcecomposite',
      'DataBar Omni': 'databaromnicomposite',
      'DataBar Stacked': 'databarstackedcomposite',
      'DataBar Stacked Omni': 'databarstackedomnicomposite',
      'DataBar Truncated': 'databartruncatedcomposite',
      'DataBar Limited': 'databarlimitedcomposite',
      'DataBar Expanded': 'databarexpandedcomposite',
      'DataBar Expanded Stacked': 'databarexpandedstackedcomposite',
    },
  },
  {
    id: 'gs1-coupon',
    name: 'GS1 North American Coupon',
    category: 'gs1',
    shape: 'stacked',
    bcid: 'gs1northamericancoupon',
    bwipOptions: { includetext: true, segments: 8 },
    zxing: 'DataBarExpStk',
    pills: 'S',
    input: gs1Input('(8110)106141416543213500110000310123196000', { required: ['8110'] }),
  },
  // Industrial -----------------------------------------------------------------------------
  {
    id: 'code128',
    name: 'Code 128',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code128',
    bwipOptions: { includetext: true },
    zxing: 'Code128',
    pills: 'S',
    common: { rank: 5, use: 'Shipping, logistics, memberships' },
    input: linear('latin1', 'MEMBER-0042-7781'),
  },
  {
    id: 'code39',
    name: 'Code 39',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code39',
    bwipOptions: { includetext: true },
    zxing: 'Code39',
    pills: 'S',
    input: linear('code39', 'CODE 39-2026'),
  },
  {
    id: 'code39-ext',
    name: 'Code 39 Full ASCII',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code39ext',
    bwipOptions: { includetext: true },
    zxing: 'Code39Ext',
    pills: 'S',
    input: linear('ascii', 'Code39 Ext!'),
  },
  {
    id: 'code93',
    name: 'Code 93',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code93',
    bwipOptions: { includetext: true, includecheck: true },
    zxing: 'Code93',
    pills: 'S',
    input: linear('code39', 'CODE 93-2026'),
  },
  {
    id: 'code93-ext',
    name: 'Code 93 Full ASCII',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code93ext',
    bwipOptions: { includetext: true, includecheck: true },
    zxing: 'Code93',
    pills: 'S',
    input: linear('ascii', 'Code93 Ext!'),
  },
  {
    id: 'codabar',
    name: 'Codabar',
    category: 'industrial',
    shape: 'linear',
    bcid: 'rationalizedCodabar',
    bwipOptions: { includetext: true },
    zxing: 'Codabar',
    pills: 'S',
    common: { rank: 7, use: 'Libraries, blood banks' },
    input: linear('codabar', 'A31117013206375B'),
  },
  {
    id: 'itf',
    name: 'Interleaved 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'interleaved2of5',
    bwipOptions: { includetext: true },
    zxing: 'ITF',
    pills: 'S',
    input: linear('digits', '2401234567', { even: true }),
  },
  {
    id: 'itf14',
    name: 'ITF-14',
    category: 'industrial',
    shape: 'linear',
    bcid: 'itf14',
    bwipOptions: { includetext: true },
    zxing: 'ITF14',
    pills: 'S',
    input: { charset: 'digits', lengths: [13, 14], checkDigit: 'gs1', example: '15400141288763' },
  },
  {
    id: 'telepen',
    name: 'Telepen',
    category: 'industrial',
    shape: 'linear',
    bcid: 'telepen',
    bwipOptions: { includetext: true },
    zxing: 'TelepenAlpha',
    pills: 'S',
    input: linear('ascii', 'Telepen 42'),
  },
  {
    id: 'telepen-numeric',
    name: 'Telepen Numeric',
    category: 'industrial',
    shape: 'linear',
    bcid: 'telepennumeric',
    bwipOptions: { includetext: true },
    zxing: 'TelepenNumeric',
    pills: 'S',
    input: linear('digits', '01234567', { even: true }),
  },
  {
    id: 'logmars',
    name: 'LOGMARS',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code39',
    bwipOptions: { includetext: true, includecheck: true, includecheckintext: true },
    zxing: 'Code39',
    pills: 'S',
    input: linear('code39', 'NSN-1005-01-123-4567'),
  },
  {
    id: 'vin',
    name: 'VIN',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code39',
    bwipOptions: { includetext: true },
    zxing: 'Code39',
    pills: 'S',
    input: { charset: 'vin', lengths: [17], checkDigit: 'vin', example: '1M8GDM9AXKP042788' },
  },
  {
    id: 'dx-film-edge',
    name: 'DX Film Edge',
    category: 'industrial',
    shape: 'linear',
    bcid: null,
    zxing: 'DXFilmEdge',
    pills: 'R',
    input: { charset: 'digits', example: '' },
  },
  {
    id: 'code11',
    name: 'Code 11',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code11',
    bwipOptions: { includetext: true, includecheck: true },
    zxing: null,
    pills: 'C',
    input: linear('code11', '0123-4567'),
  },
  {
    id: 'msi',
    name: 'MSI Plessey',
    category: 'industrial',
    shape: 'linear',
    bcid: 'msi',
    bwipOptions: { includetext: true, includecheck: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '0123456789'),
  },
  {
    id: 'plessey',
    name: 'Plessey',
    category: 'industrial',
    shape: 'linear',
    bcid: 'plessey',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('hex', '01234ABCD'),
  },
  {
    id: 'code2of5',
    name: 'Standard 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'code2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'industrial2of5',
    name: 'Industrial 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'industrial2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'iata2of5',
    name: 'IATA 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'iata2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'matrix2of5',
    name: 'Matrix 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'matrix2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'coop2of5',
    name: 'COOP 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'coop2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'datalogic2of5',
    name: 'Datalogic 2 of 5',
    category: 'industrial',
    shape: 'linear',
    bcid: 'datalogic2of5',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('digits', '01234567'),
  },
  {
    id: 'channelcode',
    name: 'Channel Code',
    category: 'industrial',
    shape: 'linear',
    bcid: 'channelcode',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: { min: 2, max: 7 }, example: '3493' },
  },
  {
    id: 'bc412',
    name: 'BC412',
    category: 'industrial',
    shape: 'linear',
    bcid: 'bc412',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('bc412', 'BC412SEMI'),
  },
  {
    id: 'posicode',
    name: 'PosiCode',
    category: 'industrial',
    shape: 'linear',
    bcid: 'posicode',
    bwipOptions: { includetext: true },
    zxing: null,
    pills: 'C',
    input: linear('ascii', 'ABC123'),
  },
  {
    id: 'flattermarken',
    name: 'Flattermarken',
    category: 'industrial',
    shape: 'linear',
    bcid: 'flattermarken',
    zxing: null,
    pills: 'C',
    input: linear('digits', '11099'),
  },
  // Postal ---------------------------------------------------------------------------------
  {
    id: 'usps-imb',
    name: 'USPS Intelligent Mail',
    category: 'postal',
    shape: 'postal',
    bcid: 'onecode',
    zxing: 'USPSIMb',
    pills: 'S',
    common: { rank: 14, use: 'US letter mail' },
    input: { charset: 'digits', lengths: [20, 25, 29, 31], example: '01234567094987654321' },
  },
  {
    id: 'postnet',
    name: 'POSTNET',
    category: 'postal',
    shape: 'postal',
    bcid: 'postnet',
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: [5, 9, 11], example: '12345' },
  },
  {
    id: 'planet',
    name: 'PLANET',
    category: 'postal',
    shape: 'postal',
    bcid: 'planet',
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: [11, 13], example: '01234567890' },
  },
  {
    id: 'royalmail',
    name: 'Royal Mail 4-State',
    category: 'postal',
    shape: 'postal',
    bcid: 'royalmail',
    zxing: 'RM4SCC',
    pills: 'S',
    input: linear('alnum', 'LE28HS9Z'),
  },
  {
    id: 'mailmark',
    name: 'Royal Mail Mailmark',
    category: 'postal',
    shape: 'matrix',
    bcid: 'mailmark',
    bwipOptions: { type: '29' },
    zxing: null,
    pills: 'C',
    input: {
      charset: 'ascii',
      lengths: { min: 45, max: 90 },
      example: 'JGB 012100123412345678AB19XY1A 0             www.xyz.com',
    },
  },
  {
    id: 'kix',
    name: 'Dutch KIX',
    category: 'postal',
    shape: 'postal',
    bcid: 'kix',
    zxing: 'KIX',
    pills: 'S',
    input: linear('alnum', '1231FZ13XHS'),
  },
  {
    id: 'auspost',
    name: 'Australia Post',
    category: 'postal',
    shape: 'postal',
    bcid: 'auspost',
    zxing: 'AusPost',
    pills: 'S',
    input: { charset: 'auspost', lengths: { min: 10, max: 41 }, example: '5956439111ABA 9' },
  },
  {
    id: 'japanpost',
    name: 'Japan Post',
    category: 'postal',
    shape: 'postal',
    bcid: 'japanpost',
    zxing: 'JapanPost',
    pills: 'S',
    input: { charset: 'japanpost', lengths: { min: 7, max: 20 }, example: '6540123789-A-K-Z' },
  },
  {
    id: 'leitcode',
    name: 'Deutsche Post Leitcode',
    category: 'postal',
    shape: 'linear',
    bcid: 'leitcode',
    bwipOptions: { includetext: true },
    zxing: 'ITF',
    pills: 'S',
    input: {
      charset: 'digits',
      lengths: [13, 14],
      checkDigit: 'deutsche-post',
      example: '21348075016401',
    },
  },
  {
    id: 'identcode',
    name: 'Deutsche Post Identcode',
    category: 'postal',
    shape: 'linear',
    bcid: 'identcode',
    bwipOptions: { includetext: true },
    zxing: 'ITF',
    pills: 'S',
    input: {
      charset: 'digits',
      lengths: [11, 12],
      checkDigit: 'deutsche-post',
      example: '563102430313',
    },
  },
  {
    id: 'daft',
    name: 'DAFT',
    category: 'postal',
    shape: 'postal',
    bcid: 'daft',
    zxing: null,
    pills: 'C',
    input: linear('daft', 'FATDAFTDAD'),
  },
  // Pharma & health ------------------------------------------------------------------------
  {
    id: 'pharmacode',
    name: 'Pharmacode',
    category: 'pharma',
    shape: 'linear',
    bcid: 'pharmacode',
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: { min: 1, max: 6 }, example: '117480' },
  },
  {
    id: 'pharmacode2',
    name: 'Two-track Pharmacode',
    category: 'pharma',
    shape: 'linear',
    bcid: 'pharmacode2',
    zxing: null,
    pills: 'C',
    input: { charset: 'digits', lengths: { min: 1, max: 8 }, example: '117480' },
  },
  {
    id: 'pzn',
    name: 'PZN',
    category: 'pharma',
    shape: 'linear',
    bcid: 'pzn',
    bwipOptions: { includetext: true, pzn8: true },
    zxing: 'PZN',
    pills: 'S',
    input: { charset: 'digits', lengths: [7, 8], checkDigit: 'pzn', example: '12345678' },
  },
  {
    id: 'code32',
    name: 'Italian Pharmacode (Code 32)',
    category: 'pharma',
    shape: 'linear',
    bcid: 'code32',
    bwipOptions: { includetext: true },
    zxing: 'Code32',
    pills: 'S',
    input: { charset: 'digits', lengths: [8, 9], checkDigit: 'code32', example: '012345676' },
  },
  {
    id: 'hibc-code39',
    name: 'HIBC Code 39',
    category: 'pharma',
    shape: 'linear',
    bcid: 'hibccode39',
    bwipOptions: { includetext: true },
    zxing: 'Code39',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-code128',
    name: 'HIBC Code 128',
    category: 'pharma',
    shape: 'linear',
    bcid: 'hibccode128',
    bwipOptions: { includetext: true },
    zxing: 'Code128',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-datamatrix',
    name: 'HIBC Data Matrix',
    category: 'pharma',
    shape: 'matrix',
    bcid: 'hibcdatamatrix',
    zxing: 'DataMatrix',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-qr',
    name: 'HIBC QR Code',
    category: 'pharma',
    shape: 'matrix',
    bcid: 'hibcqrcode',
    zxing: 'QRCode',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-pdf417',
    name: 'HIBC PDF417',
    category: 'pharma',
    shape: 'stacked',
    bcid: 'hibcpdf417',
    zxing: 'PDF417',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-micropdf417',
    name: 'HIBC MicroPDF417',
    category: 'pharma',
    shape: 'stacked',
    bcid: 'hibcmicropdf417',
    zxing: 'MicroPDF417',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-aztec',
    name: 'HIBC Aztec',
    category: 'pharma',
    shape: 'matrix',
    bcid: 'hibcazteccode',
    zxing: 'AztecCode',
    pills: 'S',
    input: hibc(),
  },
  {
    id: 'hibc-codablock-f',
    name: 'HIBC Codablock F',
    category: 'pharma',
    shape: 'stacked',
    bcid: 'hibccodablockf',
    zxing: null,
    pills: 'C',
    input: hibc(),
  },
];

export const FORMATS: readonly FormatEntry[] = DEFS.map(({ pills, bwipOptions, ...rest }) => ({
  ...rest,
  bwipOptions: bwipOptions ?? {},
  scannable: pills !== 'C',
  creatable: pills !== 'R',
}));

export type FormatId = string;

const BY_ID = new Map(FORMATS.map((f) => [f.id, f]));

export function getFormat(id: FormatId): FormatEntry | undefined {
  return BY_ID.get(id);
}

/** Display name for a stored format id; unknown ids (e.g. "zxing:OtherBarcode") show as-is. */
export function formatName(id: FormatId): string {
  return BY_ID.get(id)?.name ?? id.replace(/^zxing:/, '');
}

export function formatsInCategory(category: FormatCategory): FormatEntry[] {
  return FORMATS.filter((f) => f.category === category);
}

/** Every category with its formats, in the Format picker's order. */
export function formatsByCategory(
  list: readonly FormatEntry[] = FORMATS
): { category: FormatCategory; title: string; formats: FormatEntry[] }[] {
  return FORMAT_CATEGORIES.map((c) => ({
    category: c.id,
    title: c.title,
    formats: list.filter((f) => f.category === c.id),
  })).filter((g) => g.formats.length > 0);
}

/** The Common list, in order. */
export function commonFormats(): FormatEntry[] {
  return FORMATS.filter((f) => f.common).sort((a, b) => a.common!.rank - b.common!.rank);
}

export type FormatFilter = 'all' | 'scan-and-create' | 'create-only';

/** The Format picker's search and switch (All · Scan & create · Create only). */
export function filterFormats(query = '', filter: FormatFilter = 'all'): FormatEntry[] {
  const q = query.trim().toLowerCase();
  return FORMATS.filter((f) => {
    if (filter === 'scan-and-create' && !(f.scannable && f.creatable)) return false;
    if (filter === 'create-only' && f.scannable) return false;
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.id.includes(q) ||
      (f.common?.name ?? '').toLowerCase().includes(q)
    );
  });
}

/** zxing format names to request for a set of formats (the "Formats to look for" setting). */
export function zxingFormatsFor(ids: readonly FormatId[]): string[] {
  const out = new Set<string>();
  for (const id of ids) {
    const z = BY_ID.get(id)?.zxing;
    if (z) out.add(z);
  }
  return [...out];
}

// ---------------------------------------------------------------------------------------------
// Resolving what a reader reports to the most specific registry entry

/** zxing names (zxing-cpp 2.x and 3.x, the Android/iOS wrapper enums) → zxing-wasm 3 names. */
const ZXING_ALIASES: Record<string, string> = {
  qrcode: 'QRCode',
  qrcodemodel2: 'QRCode',
  qrcodemodel1: 'QRCodeModel1',
  microqrcode: 'MicroQRCode',
  microqr: 'MicroQRCode',
  rmqrcode: 'RMQRCode',
  rmqr: 'RMQRCode',
  datamatrix: 'DataMatrix',
  aztec: 'Aztec',
  azteccode: 'AztecCode',
  aztecrune: 'AztecRune',
  pdf417: 'PDF417',
  compactpdf417: 'CompactPDF417',
  micropdf417: 'MicroPDF417',
  maxicode: 'MaxiCode',
  codabar: 'Codabar',
  code39: 'Code39',
  code39std: 'Code39',
  code39ext: 'Code39Ext',
  code39extended: 'Code39Ext',
  code32: 'Code32',
  pzn: 'PZN',
  code93: 'Code93',
  code128: 'Code128',
  itf: 'ITF',
  itf14: 'ITF14',
  databar: 'DataBarOmni',
  databaromni: 'DataBarOmni',
  rss14: 'DataBarOmni',
  databarstk: 'DataBarStk',
  databarstacked: 'DataBarStk',
  databarstkomni: 'DataBarStkOmni',
  databarstackedomni: 'DataBarStkOmni',
  databarltd: 'DataBarLtd',
  databarlimited: 'DataBarLtd',
  rsslimited: 'DataBarLtd',
  databarexp: 'DataBarExp',
  databarexpanded: 'DataBarExp',
  rssexpanded: 'DataBarExp',
  databarexpstk: 'DataBarExpStk',
  databarexpandedstacked: 'DataBarExpStk',
  eanupc: 'EANUPC',
  ean13: 'EAN13',
  ean8: 'EAN8',
  ean5: 'EAN5',
  ean2: 'EAN2',
  isbn: 'ISBN',
  upca: 'UPCA',
  upce: 'UPCE',
  telepen: 'TelepenAlpha',
  telepenalpha: 'TelepenAlpha',
  telepennumeric: 'TelepenNumeric',
  dxfilmedge: 'DXFilmEdge',
  // Jackalope's.
  dotcode: 'DotCode',
  hanxin: 'HanXin',
  uspsimb: 'USPSIMb',
  rm4scc: 'RM4SCC',
  kix: 'KIX',
  auspost: 'AusPost',
  japanpost: 'JapanPost',
};

/** Normalises any spelling of a zxing format name ("EAN-13", "DATA_BAR_EXPANDED"…). */
export function canonicalZxingName(name: string): string | undefined {
  return ZXING_ALIASES[name.toLowerCase().replace(/[^a-z0-9]/g, '')];
}

export type ScanIdentity = Pick<ScanResult, 'format' | 'text'> &
  Partial<Pick<ScanResult, 'contentType' | 'symbologyIdentifier' | 'version' | 'extra'>>;

const isGs1Scan = (scan: ScanIdentity) =>
  scan.contentType === 'GS1' || /^\](C1|d2|Q3|Q4|e0|J1)$/.test(scan.symbologyIdentifier ?? '');

function gs1Ais(text: string): string[] {
  const data = parseGs1Hri(text) ?? parseGs1Raw(text);
  return data ? data.elements.map((e) => e.ai) : [];
}

/** Code 39 Full ASCII: each character's two-character encoding in the basic set. */
const CODE39_EXT: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  const letter = (i: number) => String.fromCharCode(65 + i);
  for (let c = 1; c <= 26; c++) map[String.fromCharCode(c)] = `$${letter(c - 1)}`;
  for (let c = 97; c <= 122; c++) map[String.fromCharCode(c)] = `+${letter(c - 97)}`;
  Array.from('!"#$%&\'()*+,').forEach((ch, i) => (map[ch] = `/${letter(i)}`));
  map['/'] = '/O';
  map[':'] = '/Z';
  [27, 28, 29, 30, 31].forEach((c, i) => (map[String.fromCharCode(c)] = `%${letter(i)}`));
  Array.from(';<=>?').forEach((ch, i) => (map[ch] = `%${letter(5 + i)}`));
  Array.from('[\\]^_').forEach((ch, i) => (map[ch] = `%${letter(10 + i)}`));
  Array.from('{|}~').forEach((ch, i) => (map[ch] = `%${letter(15 + i)}`));
  map['\u007f'] = '%T';
  map['\u0000'] = '%U';
  map['@'] = '%V';
  map['`'] = '%W';
  return map;
})();

/** Reverses Code 39 Full ASCII decoding ("a" → "+A") to recover the symbol's basic characters. */
export function code39Basic(text: string): string {
  let out = '';
  for (const ch of text) out += /[0-9A-Z .-]/.test(ch) ? ch : (CODE39_EXT[ch] ?? ch);
  return out;
}

/** HIBC data: "+" then Code 39 characters, ending in a valid mod-43 check character. */
export function isHibc(text: string): boolean {
  if (!/^\+[0-9A-Z \-.$/+%]{2,}$/.test(text)) return false;
  return mod43CheckChar(text.slice(0, -1)) === text[text.length - 1];
}

const DMRE_SIZES = new Set([
  '8x48',
  '8x64',
  '8x80',
  '8x96',
  '8x120',
  '8x144',
  '12x64',
  '12x88',
  '16x64',
  '20x36',
  '20x44',
  '20x64',
  '22x48',
  '24x48',
  '24x64',
  '26x40',
  '26x48',
  '26x64',
]);

function dataMatrixShape(version: string | undefined): 'square' | 'rect' | 'dmre' | undefined {
  const m = /^(\d+)\s*x\s*(\d+)$/i.exec(version ?? '');
  if (!m) return undefined;
  if (m[1] === m[2]) return 'square';
  return DMRE_SIZES.has(`${m[1]}x${m[2]}`) ? 'dmre' : 'rect';
}

/**
 * The registry entry for what a reader reported, using the text, content type and symbology
 * identifier to pick the most specific format: zxing reports UPC-A, ISBN, ISSN and ISMN as
 * EAN-13, GS1-128/EAN-14/SSCC-18 as Code 128 with GS1 content, HIBC as the base symbology, and
 * so on. Returns undefined for formats the registry does not know.
 */
export function resolveFormat(scan: ScanIdentity): FormatEntry | undefined {
  const z = canonicalZxingName(scan.format);
  const text = scan.text;
  const pick = (id: string) => BY_ID.get(id);
  switch (z) {
    case 'QRCode':
      if (isGs1Scan(scan)) return pick('gs1-qr');
      if (/^SPC\r?\n0[12]00\r?\n/.test(text)) return pick('swiss-qr');
      if (isHibc(text)) return pick('hibc-qr');
      if (parseDigitalLink(text)) return pick('gs1-digital-link');
      return pick('qr');
    case 'QRCodeModel1':
      return pick('qr-model1');
    case 'MicroQRCode':
      return pick('micro-qr');
    case 'RMQRCode':
      return pick('rmqr');
    case 'DataMatrix': {
      if (isGs1Scan(scan)) return pick('gs1-datamatrix');
      if (isHibc(text)) return pick('hibc-datamatrix');
      const shape = dataMatrixShape(scan.version);
      return pick(
        shape === 'dmre' ? 'datamatrix-dmre' : shape === 'rect' ? 'datamatrix-rect' : 'datamatrix'
      );
    }
    case 'Aztec':
    case 'AztecCode':
    case 'AztecRune':
      if (z === 'AztecRune' || scan.symbologyIdentifier === ']zC') return pick('aztec-rune');
      return pick(isHibc(text) ? 'hibc-aztec' : 'aztec');
    case 'PDF417':
    case 'CompactPDF417':
      if (isHibc(text)) return pick('hibc-pdf417');
      return pick(z === 'CompactPDF417' ? 'pdf417-compact' : 'pdf417');
    case 'MicroPDF417':
      return pick(isHibc(text) ? 'hibc-micropdf417' : 'micropdf417');
    case 'MaxiCode':
      return pick('maxicode');
    case 'EANUPC':
    case 'EAN13':
    case 'UPCA':
    case 'ISBN': {
      // Ignore an add-on ("9781571452443 90000"): it says nothing about the main symbol.
      const digits = (text.trim().split(/\s+/)[0] ?? '').replace(/\D/g, '');
      if (digits.length === 12) return pick('upca');
      if (digits.startsWith('9790')) return pick('ismn');
      if (digits.startsWith('977')) return pick('issn');
      if (digits.startsWith('978') || digits.startsWith('979')) return pick('isbn');
      if (z === 'UPCA' || (digits.length === 13 && digits.startsWith('0'))) return pick('upca');
      if (z === 'EANUPC' && digits.length === 8) return pick('ean8');
      return pick('ean13');
    }
    case 'EAN8':
      return pick('ean8');
    case 'UPCE':
      return pick('upce');
    case 'EAN5':
      return pick('ean5');
    case 'EAN2':
      return pick('ean2');
    case 'Code128': {
      if (isGs1Scan(scan)) {
        const ais = gs1Ais(text);
        if (ais.length === 1 && ais[0] === '00') return pick('sscc18');
        if (ais.length === 1 && ais[0] === '01') return pick('ean14');
        return pick('gs1-128');
      }
      return pick(isHibc(text) ? 'hibc-code128' : 'code128');
    }
    case 'Code39':
    case 'Code39Ext': {
      const basic = z === 'Code39Ext' ? code39Basic(text) : text;
      if (isHibc(basic)) return pick('hibc-code39');
      if (/^-\d{7,8}$/.test(text) && isPznValid(text.slice(1))) return pick('pzn');
      if (/^[0-9A-HJ-NPR-Z]{17}$/.test(text)) return pick('vin');
      return pick(z === 'Code39Ext' ? 'code39-ext' : 'code39');
    }
    case 'Code32':
      return pick('code32');
    case 'PZN':
      return pick('pzn');
    case 'Code93':
      return pick(/^[0-9A-Z \-.$/+%]*$/.test(text) ? 'code93' : 'code93-ext');
    case 'Codabar':
      return pick('codabar');
    case 'ITF':
    case 'ITF14': {
      if (z === 'ITF14' || (/^\d{14}$/.test(text) && isGs1Valid(text))) return pick('itf14');
      if (/^\d{14}$/.test(text) && deutschePostCheckDigit(text.slice(0, 13)) === Number(text[13])) {
        return pick('leitcode');
      }
      if (/^\d{12}$/.test(text) && deutschePostCheckDigit(text.slice(0, 11)) === Number(text[11])) {
        return pick('identcode');
      }
      return pick('itf');
    }
    case 'DataBarOmni':
      return pick('databar-omni');
    case 'DataBarStk':
      return pick('databar-stacked');
    case 'DataBarStkOmni':
      return pick('databar-stacked-omni');
    case 'DataBarLtd':
      return pick('databar-limited');
    case 'DataBarExp':
    case 'DataBarExpStk': {
      const ais = gs1Ais(text);
      if (ais.includes('8110') || ais.includes('8112')) return pick('gs1-coupon');
      return pick(z === 'DataBarExpStk' ? 'databar-expanded-stacked' : 'databar-expanded');
    }
    case 'TelepenAlpha':
      return pick('telepen');
    case 'TelepenNumeric':
      return pick('telepen-numeric');
    case 'DXFilmEdge':
      return pick('dx-film-edge');
    case 'DotCode':
      return pick(isGs1Scan(scan) ? 'gs1-dotcode' : 'dotcode');
    case 'HanXin':
      return pick('hanxin');
    case 'USPSIMb':
      return pick('usps-imb');
    case 'RM4SCC':
      return pick('royalmail');
    case 'KIX':
      return pick('kix');
    case 'AusPost':
      return pick('auspost');
    case 'JapanPost':
      return pick('japanpost');
    default:
      return undefined;
  }
}

/** The id to store for a scan: the registry id, or "zxing:<name>" for an unknown format. */
export function formatIdForScan(scan: ScanIdentity): FormatId {
  return resolveFormat(scan)?.id ?? `zxing:${scan.format}`;
}

/** Maps a zxing ContentType to the stored Code.contentType. */
export function storedContentType(
  contentType: ContentType
): 'text' | 'binary' | 'gs1' | 'iso15434' | 'mixed' {
  switch (contentType) {
    case 'GS1':
      return 'gs1';
    case 'ISO15434':
      return 'iso15434';
    case 'Binary':
      return 'binary';
    case 'Mixed':
      return 'mixed';
    default:
      return 'text';
  }
}

// ---------------------------------------------------------------------------------------------
// Input rules

export type InputProblem =
  'empty' | 'characters' | 'length' | 'check-digit' | 'capacity' | 'syntax' | 'not-creatable';

export type InputCheck = { ok: true } | { ok: false; problem: InputProblem; message: string };

const QR_ALNUM = /^[0-9A-Z $%*+\-./:]*$/;

/** How much of the capacity a payload uses, by the cheapest mode it fits. */
export function fitsCapacity(text: string, capacity: Capacity): boolean {
  if (/^[0-9]*$/.test(text)) return text.length <= capacity.numeric;
  if (QR_ALNUM.test(text)) return text.length <= capacity.alphanumeric;
  return utf8Encode(text).length <= capacity.bytes;
}

function upceToUpca(upce: string): string {
  const d = upce.slice(1, 7);
  const last = d[5];
  let body: string;
  if (last <= '2') body = `${d[0]}${d[1]}${last}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === '3') body = `${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === '4') body = `${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${last}`;
  return upce[0] + body;
}

/** Expands an 8-digit UPC-E (or 7 digits without the check digit) to the 12-digit UPC-A. */
export function expandUpce(upce: string): string {
  const upca11 = upceToUpca(upce.slice(0, 7));
  return upca11 + gs1CheckDigit(upca11);
}

function checkDigitOk(algorithm: CheckAlgorithm, value: string, longest: boolean): boolean {
  switch (algorithm) {
    case 'gs1':
      return !longest || isGs1Valid(value);
    case 'upce':
      return !longest || expandUpce(value)[11] === value[7];
    case 'isbn':
      if (value.length === 10) return isIsbn10Valid(value);
      if (value.length === 13) return isGs1Valid(value) && /^97[89]/.test(value);
      return value.length === 12 ? /^97[89]/.test(value) : true;
    case 'issn':
      return isIssnValid(value.slice(0, 9));
    case 'ismn': {
      const digits = value.replace(/^M/i, '9790').replace(/-/g, '');
      return digits.length === 12 || (digits.length === 13 && isGs1Valid(digits));
    }
    case 'pzn':
      return !longest || isPznValid(value);
    case 'code32':
      return !longest || code32CheckDigit(value.slice(0, 8)) === Number(value[8]);
    case 'deutsche-post':
      return (
        !longest || deutschePostCheckDigit(value.slice(0, -1)) === Number(value[value.length - 1])
      );
    case 'vin':
      return /^[0-9A-HJ-NPR-Z]{17}$/.test(value);
    default:
      return true;
  }
}

function checkSyntax(entry: FormatEntry, text: string): string | null {
  const rules = entry.input;
  switch (rules.syntax) {
    case 'gs1': {
      const data = parseGs1Hri(text);
      if (!data) return 'Use GS1 element strings like (01)09521234543213(10)ABC';
      const bad = data.elements.find((e) => e.problems.length > 0);
      if (bad) return `AI (${bad.ai}): ${bad.problems.join(', ')}`;
      const ais = data.elements.map((e) => e.ai);
      if (rules.gs1?.only && ais.some((a) => !rules.gs1!.only!.includes(a))) {
        return `Only AI ${rules.gs1.only.map((a) => `(${a})`).join(', ')}`;
      }
      const missing = rules.gs1?.required?.find((a) => !ais.includes(a));
      if (missing) return `Needs AI (${missing})`;
      return null;
    }
    case 'gs1-composite': {
      const [lin, cc, ...rest] = text.split('|');
      if (rest.length || !lin || !cc || !parseGs1Hri(lin) || !parseGs1Hri(cc)) {
        return 'Use linear|composite GS1 element strings';
      }
      return null;
    }
    case 'digital-link': {
      const data = parseDigitalLink(text);
      if (!data) return 'Use a GS1 Digital Link URL';
      const bad = data.elements.find((e) => e.problems.length > 0);
      return bad ? `AI (${bad.ai}): ${bad.problems.join(', ')}` : null;
    }
    case 'swissqr':
      return parseSwissQr(text) ? null : 'Not a Swiss QR-bill payload';
    default:
      return null;
  }
}

/** Checks a payload against a format's input rules before it goes to bwip-js. */
export function checkInput(entry: FormatEntry, text: string): InputCheck {
  const rules = entry.input;
  if (!entry.creatable) {
    return { ok: false, problem: 'not-creatable', message: `${entry.name} cannot be created` };
  }
  if (text === '') return { ok: false, problem: 'empty', message: 'Enter some data' };
  const syntax = checkSyntax(entry, text);
  if (syntax) return { ok: false, problem: 'syntax', message: syntax };
  if (!CHARSETS[rules.charset].pattern.test(text)) {
    return { ok: false, problem: 'characters', message: `Use ${CHARSETS[rules.charset].label}` };
  }
  const counted = rules.ignore
    ? text
        .split('')
        .filter((c) => !rules.ignore!.includes(c))
        .join('')
    : text;
  const len = counted.length;
  let longest = false;
  if (Array.isArray(rules.lengths)) {
    const lengths = rules.lengths as readonly number[];
    if (!lengths.includes(len)) {
      return { ok: false, problem: 'length', message: `Use ${lengths.join(' or ')} characters` };
    }
    longest = len === Math.max(...lengths);
  } else if (rules.lengths) {
    const { min, max } = rules.lengths as { min: number; max: number };
    if (len < min || len > max) {
      return {
        ok: false,
        problem: 'length',
        message: min === max ? `Use ${min} characters` : `Use ${min} to ${max} characters`,
      };
    }
  }
  if (rules.even && len % 2 !== 0) {
    return { ok: false, problem: 'length', message: 'Use an even number of digits' };
  }
  if (rules.checkDigit && !checkDigitOk(rules.checkDigit, counted, longest)) {
    return { ok: false, problem: 'check-digit', message: 'The check digit is wrong' };
  }
  if (rules.capacity && !fitsCapacity(text, rules.capacity)) {
    return { ok: false, problem: 'capacity', message: `Too much data for ${entry.name}` };
  }
  return { ok: true };
}

/** Creatable formats that can carry this payload (the Editor's filtered Format picker). */
export function formatsForPayload(
  text: string,
  list: readonly FormatEntry[] = FORMATS
): FormatEntry[] {
  return list.filter((f) => f.creatable && checkInput(f, text).ok);
}

/** Formats that can carry these bytes: as text when they are UTF-8, else as raw bytes. */
export function formatsForBytes(bytes: Uint8Array): FormatEntry[] {
  if (isValidUtf8(bytes)) return formatsForPayload(utf8Decode(bytes));
  return FORMATS.filter(
    (f) =>
      f.creatable &&
      f.input.charset === 'any' &&
      !f.input.syntax &&
      f.input.capacity !== undefined &&
      bytes.length <= f.input.capacity.bytes
  );
}

/** Tidies common input slips the user should not have to fix by hand. */
export function normalizeInput(entry: FormatEntry, text: string): string {
  const t = text.trim();
  switch (entry.input.charset) {
    case 'code39':
    case 'alnum':
    case 'bc412':
    case 'vin':
    case 'daft':
    case 'japanpost':
    case 'hex':
      return t.toUpperCase();
    case 'codabar': {
      const u = t.toUpperCase();
      return /^[A-D]/.test(u) && /[A-D]$/.test(u) ? u : `A${u.replace(/^[A-D]|[A-D]$/g, '')}B`;
    }
    case 'issn':
      return /^\d{7}[\dX]$/i.test(t) ? `${t.slice(0, 4)}-${t.slice(4).toUpperCase()}` : t;
    default:
      return entry.input.charset === 'digits' ? t.replace(/\s/g, '') : text;
  }
}

/**
 * The text a reader will decode from the symbol made for this payload: GS1 element strings
 * become their raw form with GS separators, omitted check digits are added, book numbers
 * become their EAN-13, and HIBC and LOGMARS gain their mod-43 check characters. Created codes
 * store this as their bytes, so scanning one later merges into it.
 */
export function encodedText(entry: FormatEntry, text: string): string {
  const rules = entry.input;
  if (rules.syntax === 'gs1') {
    const data = parseGs1Hri(text);
    return data ? toGs1Raw(data.elements) : text;
  }
  if (entry.id.startsWith('hibc-')) return `+${text}${mod43CheckChar(`+${text}`)}`;
  if (entry.id === 'logmars') return text + mod43CheckChar(text);
  if (entry.id === 'aztec-rune') return text.padStart(3, '0');
  if (entry.id === 'pzn') return `-${text}`;
  if (entry.id === 'code32') {
    return `A${text.length === 8 ? text + code32CheckDigit(text) : text}`;
  }
  const lengths = Array.isArray(rules.lengths) ? (rules.lengths as readonly number[]) : null;
  const short = lengths !== null && text.length === Math.min(...lengths) && /^\d+$/.test(text);
  switch (rules.checkDigit) {
    case 'gs1':
      return short ? text + gs1CheckDigit(text) : text;
    case 'upce':
      return short ? text + expandUpce(text)[11] : text;
    case 'deutsche-post':
      return short ? text + deutschePostCheckDigit(text) : text;
    case 'isbn': {
      const d = text.replace(/-/g, '').toUpperCase();
      if (d.length === 9 || d.length === 10) {
        const ean = `978${d.slice(0, 9)}`;
        return ean + gs1CheckDigit(ean);
      }
      return d.length === 12 ? d + gs1CheckDigit(d) : d;
    }
    case 'issn': {
      const m = /^(\d{4})-(\d{3})[\dX](?: (\d{2}))?/i.exec(text);
      if (!m) return text;
      const ean = `977${m[1]}${m[2]}${m[3] ?? '00'}`;
      return ean + gs1CheckDigit(ean);
    }
    case 'ismn': {
      const d = text.replace(/-/g, '').replace(/^M/i, '9790');
      return d.length === 12 ? d + gs1CheckDigit(d) : d;
    }
    default:
      return text;
  }
}

/**
 * The bwip-js encoder and text for a payload. bwip-js wants ISBN and ISMN hyphenated, and
 * correct hyphenation needs the registration-group tables, so undashed book numbers are drawn
 * as the plain EAN-13 they encode.
 */
export function bwipEncoding(
  entry: FormatEntry,
  text: string
): { bcid: string; text: string } | null {
  if (!entry.bcid) return null;
  if ((entry.id === 'isbn' || entry.id === 'ismn') && !text.includes('-')) {
    const withAddOn = /^(\d{13}) (\d{2}|\d{5})$/.exec(text.trim());
    if (withAddOn) return { bcid: 'ean13', text: `${withAddOn[1]} ${withAddOn[2]}` };
    const digits = text.replace(/\D/g, '');
    if (digits.length === 12 || digits.length === 13) return { bcid: 'ean13', text: digits };
    if (entry.id === 'isbn' && /^\d{9}[\dX]?$/i.test(text)) {
      return { bcid: 'ean13', text: `978${text.slice(0, 9)}` };
    }
  }
  return { bcid: entry.bcid, text };
}

/**
 * The bwip-js options for a payload: the format's defaults, then `overrides`, then a
 * `version` that fits when the format needs one chosen (rMQR). `canRender` is called with
 * candidate options and should return whether bwip-js renders them.
 */
export function fitOptions(
  entry: FormatEntry,
  text: string,
  canRender: (options: Record<string, unknown>) => boolean,
  overrides: Record<string, unknown> = {}
): Record<string, unknown> | null {
  const encoding = bwipEncoding(entry, text);
  if (!encoding) return null;
  const base = { ...entry.bwipOptions, ...overrides, ...encoding };
  if (!entry.versions || overrides.version) return canRender(base) ? base : null;
  for (const version of entry.versions) {
    const options = { ...base, version };
    if (canRender(options)) return options;
  }
  return null;
}
