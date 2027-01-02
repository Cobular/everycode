/** The codes the bench reads, drawn with bwip-js. Each covers a different part of its reader. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import bwipjs from 'bwip-js/node';
import sharp, { type Sharp } from 'sharp';

import { JACKALOPE_FORMATS } from '../../../modules/zxing/src/web/jackalope';

export type Family = 'dotcode' | 'hanxin' | 'postal';

interface Code {
  family: Family;
  id: string;
  format: keyof typeof JACKALOPE_FORMATS;
  bcid: string;
  /** What bwip-js encodes; bytes are drawn as they are. */
  data: string | Buffer;
  /** The bytes a reader must report, when they are not `data`. */
  expect?: string;
  isGs1?: boolean;
  options?: Record<string, string | number>;
  scale?: number;
}

const dotCode = (id: string, data: string | Buffer, more: Partial<Code> = {}): Code => ({
  family: 'dotcode',
  id,
  format: 'DotCode',
  bcid: 'dotcode',
  data,
  ...more,
});
const hanXin = (id: string, data: string | Buffer, more: Partial<Code> = {}): Code => ({
  family: 'hanxin',
  id,
  format: 'HanXin',
  bcid: 'hanxin',
  data,
  ...more,
});
const postal = (
  id: string,
  format: Code['format'],
  bcid: string,
  data: string,
  more: Partial<Code> = {}
): Code => ({ family: 'postal', id, format, bcid, data, ...more });

/** Versions of Han Xin, each with the number of bytes that fills it to about 80% at level 1. */
const HAN_XIN_SIZES = [
  [1, 16],
  [2, 24],
  [3, 33],
  [4, 36],
  [7, 67],
  [10, 104],
  [13, 136],
  [20, 256],
  [24, 325],
  [30, 468],
  [40, 743],
  [55, 1255],
  [70, 1897],
  [84, 2611],
] as const;

const CODES: Code[] = [
  dotCode('short', 'A12'),
  dotCode('batch', 'BATCH 2026-11-30'),
  dotCode('digits', '12345678901234'),
  dotCode('lower-case', 'Everycode reads DotCode, at last!'),
  dotCode('url', 'https://github.com/Cobular/everycode/issues/25?x=1&y=~z'),
  dotCode('controls', '\t\n\rabc\x1f\x1dQ'),
  dotCode('utf-8', Buffer.from('Grüße aus Köln – 汉信码')),
  dotCode('macro', '[)>\x1e06\x1d1P12345\x1dSABC\x1e\x04'),
  dotCode('long', 'The quick brown fox jumps over the lazy dog 0123456789 '.repeat(5)),
  dotCode('longest', 'Lorem ipsum dolor sit amet 42, consectetur 1234567890 '.repeat(14)),
  dotCode('wide', 'PACK 2042 LINE 7', { options: { columns: 48 } }),
  dotCode('tall', 'PACK 2042 LINE 7', { options: { columns: 12 } }),
  dotCode('gs1', '(01)09521234543213(10)ABC123', {
    bcid: 'gs1dotcode',
    isGs1: true,
    expect: '010952123454321310ABC123',
  }),
  dotCode('gs1-long', '(01)09506000134352(17)271231(10)ABC123(21)XYZ', {
    bcid: 'gs1dotcode',
    isGs1: true,
    expect: '01095060001343521727123110ABC123\x1d21XYZ',
  }),

  ...['L1', 'L2', 'L3', 'L4'].map((eclevel) =>
    hanXin(`text-${eclevel}`, `Han Xin ${eclevel} https://everycode.app/abc?d=1`, {
      options: { eclevel },
    })
  ),
  hanXin('digits', '31415926535897932384626433832795028841971693993751'),
  // GB 18030: 汉信码是中国自主研发的二维码, 汉信码 Han Xin 2007 标准，测试！ and 龘靐齉爩鱻麤龗灪吁龖.
  hanXin('chinese', Buffer.from('babad0c5c2ebcac7d6d0b9fad7d4d6f7d1d0b7a2b5c4b6feceacc2eb', 'hex')),
  hanXin(
    'chinese-latin',
    Buffer.from('babad0c5c2eb2048616e2058696e203230303720b1ead7bca3acb2e2cad4a3a1', 'hex')
  ),
  hanXin('chinese-rare', Buffer.from('fd93ec68fd51a08cf780fb9bfd929ebad3f5fd91', 'hex')),
  hanXin('binary', Buffer.from(Array.from({ length: 60 }, (_, i) => (i * 37 + 129) & 255))),
  ...HAN_XIN_SIZES.map(([version, bytes]) =>
    hanXin(
      `version-${version}`,
      `Version ${version} abc 0123456789 xyz `.repeat(300).slice(0, bytes),
      { options: { version, eclevel: 'L1' }, scale: version > 30 ? 4 : 6 }
    )
  ),

  postal('imb-20', 'USPSIMb', 'onecode', '01234567094987654321'),
  postal('imb-25', 'USPSIMb', 'onecode', '0123456709498765432101234'),
  postal('imb-29', 'USPSIMb', 'onecode', '01234567094987654321012345678'),
  postal('imb-31', 'USPSIMb', 'onecode', '0123456709498765432101234567891'),
  postal('imb-31-b', 'USPSIMb', 'onecode', '5337977723499754464492115231109'),
  postal('royal-mail', 'RM4SCC', 'royalmail', 'LE28HS9Z'),
  postal('royal-mail-b', 'RM4SCC', 'royalmail', 'SN34RD1A'),
  postal('kix', 'KIX', 'kix', '1231GE10BL'),
  postal('kix-b', 'KIX', 'kix', '2500GG30250'),
  postal('australia-37', 'AusPost', 'auspost', '1139549554'),
  postal('australia-52', 'AusPost', 'auspost', '5956439111ABA 9'),
  postal('australia-52-digits', 'AusPost', 'auspost', '595643911112345678', {
    options: { custinfoenc: 'numeric' },
  }),
  postal('australia-67', 'AusPost', 'auspost', '6239549554HELLO Wor#'),
  postal('japan', 'JapanPost', 'japanpost', '6540123789-A-K-Z'),
  postal('japan-b', 'JapanPost', 'japanpost', '15400233-16-4-205'),
];

export const FAMILIES: Family[] = ['dotcode', 'hanxin', 'postal'];
const nameOf = (c: Code) => `${c.family}/${c.id}`;

/** One 8-bit luminance value per pixel. */
export async function luminance(image: Sharp) {
  const { data, info } = await image
    .flatten({ background: '#fff' })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error(`expected one channel, got ${info.channels}`);
  return { data, width: info.width, height: info.height };
}

/** Draws the codes whose name starts with `only` into `folder`, and lists them for bench.cpp. */
export async function writeCorpus(folder: string, only: string): Promise<string> {
  const codes = CODES.filter((c) => nameOf(c).startsWith(only));
  if (codes.length === 0) throw new Error(`No code is called "${only}…".`);
  const lines = await Promise.all(
    codes.map(async (c, i) => {
      const isBytes = typeof c.data !== 'string';
      const png = await bwipjs.toBuffer({
        bcid: c.bcid,
        text: isBytes ? (c.data as Buffer).toString('latin1') : (c.data as string),
        scale: c.scale ?? 6,
        paddingwidth: 12,
        paddingheight: 12,
        backgroundcolor: 'FFFFFF',
        ...(isBytes && { binarytext: true }),
        ...c.options,
      } as Parameters<typeof bwipjs.toBuffer>[0]);
      const { data, width, height } = await luminance(sharp(png));
      const file = join(folder, `code-${i}.gray`);
      writeFileSync(file, data);
      const hex = Buffer.from(c.expect ?? c.data).toString('hex');
      const format = JACKALOPE_FORMATS[c.format];
      return [nameOf(c), format, c.isGs1 ? 1 : 0, hex, width, height, file].join(' ');
    })
  );
  const list = join(folder, 'corpus.txt');
  writeFileSync(list, `${lines.join('\n')}\n`);
  return list;
}
