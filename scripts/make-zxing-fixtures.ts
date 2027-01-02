/**
 * Generates the zxing test sheet: one PNG per format zxing-cpp or Jackalope can read,
 * drawn with bwip-js, plus modules/zxing/fixtures/fixtures.ts listing what each should decode to.
 *
 *   bun run fixtures:zxing
 *
 * The dev route /dev/zxing decodes every image with the native module and checks the
 * format and text. The PNGs are committed, so this only needs re-running when the list
 * changes.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import bwipjs from 'bwip-js/node';

const outDir = join(import.meta.dirname, '..', 'modules', 'zxing', 'fixtures');

interface Case {
  /** File name and test id. */
  id: string;
  bcid: string;
  /** What bwip-js encodes. */
  data: string;
  /** Format name the reader must report. */
  format: string;
  /** zxing's text (human-readable interpretation) when it differs from `data`. */
  text?: string;
  contentType?: string;
  hasECI?: boolean;
  /** Extra bwip-js options. */
  options?: Record<string, string | number | boolean>;
  /** Reader options for this image, when the defaults can't tell the format apart. */
  decode?: { formats: string[] };
}

const GS1_ELEMENTS = '(01)09506000134352(17)271231(10)ABC123';

// Real-world payloads where a format has a typical use.
const CASES: Case[] = [
  // Matrix codes
  {
    id: 'qr-code',
    bcid: 'qrcode',
    data: 'WIFI:S:Everycode Guest;T:WPA;P:correct horse battery staple;;',
    format: 'QRCode',
  },
  {
    id: 'qr-code-gs1',
    bcid: 'gs1qrcode',
    data: GS1_ELEMENTS,
    format: 'QRCode',
    contentType: 'GS1',
  },
  {
    id: 'qr-code-eci',
    bcid: 'qrcode',
    data: '^ECI000026Grüße aus Köln',
    format: 'QRCode',
    text: 'Grüße aus Köln',
    hasECI: true,
    options: { parse: true, parsefnc: true },
  },
  {
    // Needs zxing-cpp built with ZXING_ENABLE_UNICODE, which its iOS pod leaves out
    // (app.plugin.js).
    id: 'qr-code-shift-jis',
    bcid: 'qrcode',
    data: '^ECI000020^147^250^150^123^140^234',
    format: 'QRCode',
    text: '日本語',
    hasECI: true,
    options: { parse: true, parsefnc: true },
  },
  { id: 'micro-qr-code', bcid: 'microqrcode', data: 'EVERYCODE', format: 'MicroQRCode' },
  {
    id: 'rmqr-code',
    bcid: 'rectangularmicroqrcode',
    data: 'https://github.com/Cobular/everycode',
    format: 'RMQRCode',
    options: { version: 'R13x77' },
  },
  {
    id: 'data-matrix',
    bcid: 'datamatrix',
    data: 'Everycode reads Data Matrix',
    format: 'DataMatrix',
  },
  {
    id: 'data-matrix-gs1',
    bcid: 'gs1datamatrix',
    data: GS1_ELEMENTS,
    format: 'DataMatrix',
    contentType: 'GS1',
  },
  {
    id: 'data-matrix-rectangular',
    bcid: 'datamatrixrectangular',
    data: 'RECT 2026',
    format: 'DataMatrix',
  },
  // zxing reports every Aztec variant as Aztec; runes carry the ]zC identifier.
  { id: 'aztec-code', bcid: 'azteccode', data: 'Everycode Aztec', format: 'Aztec' },
  { id: 'aztec-code-compact', bcid: 'azteccodecompact', data: 'M1DOE/JANE', format: 'Aztec' },
  { id: 'aztec-rune', bcid: 'aztecrune', data: '25', format: 'Aztec', text: '025' },
  {
    id: 'pdf417',
    bcid: 'pdf417',
    data: 'M1DOE/JANE            EABC123 SFOJFKUA 0837 123Y014C0042 100',
    format: 'PDF417',
  },
  {
    id: 'pdf417-compact',
    bcid: 'pdf417compact',
    data: 'Everycode compact PDF417',
    // zxing reports compact PDF417 as PDF417.
    format: 'PDF417',
  },
  { id: 'micro-pdf417', bcid: 'micropdf417', data: 'Everycode', format: 'MicroPDF417' },
  {
    id: 'maxicode',
    bcid: 'maxicode',
    data: 'Everycode MaxiCode',
    format: 'MaxiCode',
    options: { mode: 4 },
  },

  // EAN/UPC
  { id: 'ean-13', bcid: 'ean13', data: '4006381333931', format: 'EAN13' },
  { id: 'ean-8', bcid: 'ean8', data: '96385074', format: 'EAN8' },
  // zxing reports UPC-A (and ISBN) as EAN-13, and gives UPC-E its 13-digit ]E0 content (ISO/IEC
  // 15420); the printed UPC-E digits are in extra.UPCE.
  { id: 'upc-a', bcid: 'upca', data: '036000291452', format: 'EAN13', text: '0036000291452' },
  { id: 'upc-e', bcid: 'upce', data: '01234565', format: 'UPCE', text: '0012345000065' },
  { id: 'isbn', bcid: 'isbn', data: '978-1-56619-909-4', format: 'EAN13', text: '9781566199094' },
  // Add-ons: a book's price (EAN-5) and a magazine's issue (EAN-2). zxing-cpp only finds an
  // add-on up to about 10 modules from the main symbol; bwip-js defaults to 12, so draw at 9.
  {
    id: 'isbn-addon',
    bcid: 'isbn',
    data: '978-1-57145-244-3 90000',
    format: 'EAN13',
    text: '9781571452443 90000',
    options: { addongap: 9 },
  },
  {
    id: 'issn-addon',
    bcid: 'ean13',
    data: '9771234567003 05',
    format: 'EAN13',
    text: '9771234567003 05',
    options: { addongap: 9 },
  },

  // 1D industrial
  { id: 'code-39', bcid: 'code39', data: 'EVERYCODE-39', format: 'Code39' },
  {
    id: 'code-39-extended',
    bcid: 'code39ext',
    data: 'Everycode 39',
    format: 'Code39Ext',
  },
  { id: 'code-32', bcid: 'code32', data: '14362810', format: 'Code32', text: 'A143628105' },
  // PZN8 (zxing only recognises the 8-digit form; PZN7 reads as plain Code 39).
  {
    id: 'pzn',
    bcid: 'pzn',
    data: '1234562',
    format: 'PZN',
    text: '-12345626',
    options: { pzn8: true },
  },
  {
    id: 'code-93',
    bcid: 'code93',
    data: 'EVERYCODE-93',
    format: 'Code93',
    options: { includecheck: true },
  },
  { id: 'code-128', bcid: 'code128', data: 'Everycode 128', format: 'Code128' },
  {
    id: 'gs1-128',
    bcid: 'gs1-128',
    data: '(01)09506000134352(10)ABC123',
    format: 'Code128',
    contentType: 'GS1',
  },
  { id: 'codabar', bcid: 'rationalizedCodabar', data: 'A40156B', format: 'Codabar' },
  { id: 'itf', bcid: 'interleaved2of5', data: '12345670', format: 'ITF' },
  // zxing reports ITF-14 as ITF.
  { id: 'itf-14', bcid: 'itf14', data: '15400141288763', format: 'ITF' },
  { id: 'telepen', bcid: 'telepen', data: 'Everycode', format: 'TelepenAlpha' },
  {
    id: 'telepen-numeric',
    bcid: 'telepennumeric',
    data: '1234567890',
    format: 'TelepenNumeric',
    // Numeric Telepen reads as full ASCII unless the reader is told to expect numeric.
    decode: { formats: ['TelepenNumeric'] },
  },

  // GS1 DataBar
  {
    id: 'databar-omni',
    bcid: 'databaromni',
    data: '(01)09506000134352',
    format: 'DataBarOmni',
    contentType: 'GS1',
  },
  {
    id: 'databar-stacked',
    bcid: 'databarstacked',
    data: '(01)09506000134352',
    format: 'DataBarStk',
    contentType: 'GS1',
  },
  {
    id: 'databar-stacked-omni',
    bcid: 'databarstackedomni',
    data: '(01)09506000134352',
    // zxing reports stacked omnidirectional as DataBarStk.
    format: 'DataBarStk',
    contentType: 'GS1',
  },
  {
    id: 'databar-limited',
    bcid: 'databarlimited',
    data: '(01)00012345678905',
    format: 'DataBarLtd',
    contentType: 'GS1',
  },
  {
    id: 'databar-expanded',
    bcid: 'databarexpanded',
    data: '(01)09506000134352(10)ABC123',
    format: 'DataBarExp',
    contentType: 'GS1',
  },
  {
    id: 'databar-expanded-stacked',
    bcid: 'databarexpandedstacked',
    data: '(01)09506000134352(10)ABC123',
    format: 'DataBarExpStk',
    contentType: 'GS1',
  },

  // Read by Jackalope (packages/jackalope)
  { id: 'dotcode', bcid: 'dotcode', data: 'BATCH 2026-11-30 L4', format: 'DotCode' },
  {
    id: 'dotcode-gs1',
    bcid: 'gs1dotcode',
    data: GS1_ELEMENTS,
    format: 'DotCode',
    contentType: 'GS1',
  },
  { id: 'han-xin', bcid: 'hanxin', data: '汉信码 Han Xin 2007', format: 'HanXin' },
  { id: 'usps-imb', bcid: 'onecode', data: '0123456709498765432101234567891', format: 'USPSIMb' },
  { id: 'royal-mail', bcid: 'royalmail', data: 'LE28HS9Z', format: 'RM4SCC' },
  { id: 'kix', bcid: 'kix', data: '1231FZ13XHS', format: 'KIX' },
  { id: 'australia-post', bcid: 'auspost', data: '5956439111ABA 9', format: 'AusPost' },
  { id: 'japan-post', bcid: 'japanpost', data: '6540123789-A-K-Z', format: 'JapanPost' },
  // Not covered: DX Film Edge (bwip-js has no encoder for it) and QR Code Model 1 (no
  // encoder draws it any more).
];

function isMatrix(bcid: string): boolean {
  return /qr|matrix|aztec|maxi|pdf417|dotcode|hanxin/i.test(bcid);
}

/** Codes whose bars mean something by their height. */
function isPostal(bcid: string): boolean {
  return /onecode|royalmail|kix|post/i.test(bcid);
}

async function render(c: Case): Promise<Buffer> {
  return bwipjs.toBuffer({
    bcid: c.bcid,
    text: c.data,
    scale: isMatrix(c.bcid) ? 4 : 3,
    ...(isMatrix(c.bcid) || isPostal(c.bcid) ? {} : { height: 15 }),
    // zxing needs a light quiet zone, so draw on white with padding.
    backgroundcolor: 'FFFFFF',
    paddingwidth: 12,
    paddingheight: 12,
    ...c.options,
  });
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  for (const file of readdirSync(outDir)) {
    if (file.endsWith('.png')) rmSync(join(outDir, file));
  }
  const entries: string[] = [];
  for (const c of CASES) {
    writeFileSync(join(outDir, `${c.id}.png`), await render(c));
    const fields = [
      `id: ${JSON.stringify(c.id)}`,
      `bcid: ${JSON.stringify(c.bcid)}`,
      `format: ${JSON.stringify(c.format)}`,
      `text: ${JSON.stringify(c.text ?? c.data)}`,
      ...(c.contentType ? [`contentType: ${JSON.stringify(c.contentType)}`] : []),
      ...(c.hasECI ? ['hasECI: true'] : []),
      ...(c.decode ? [`options: ${JSON.stringify(c.decode)}`] : []),
      `image: require('./${c.id}.png')`,
    ];
    entries.push(`  { ${fields.join(', ')} },`);
  }
  const source = `// Generated by scripts/make-zxing-fixtures.ts (bun run fixtures:zxing). Do not edit.
/* eslint-disable @typescript-eslint/no-require-imports */

export interface ZxingFixture {
  id: string;
  /** bwip-js encoder that drew the image. */
  bcid: string;
  /** zxing format name the reader must report. */
  format: string;
  /** zxing's text for the symbol. */
  text: string;
  contentType?: string;
  hasECI?: boolean;
  /** Reader options to decode this image with (defaults otherwise). */
  options?: { formats: string[] };
  /** Metro asset module. */
  image: number;
}

export const ZXING_FIXTURES: ZxingFixture[] = [
${entries.join('\n')}
];
`;
  writeFileSync(join(outDir, 'fixtures.ts'), source);
  console.log(`Wrote ${CASES.length} fixtures to ${outDir}`);
}

await main();
