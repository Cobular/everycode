/**
 * Jackalope, as the .wasm the web app ships. The native app compiles the same C++.
 *
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import bwipjs from 'bwip-js/node';
import sharp, { type Sharp } from 'sharp';

import { sourceHash } from '../../../../../packages/jackalope/scripts/wasm-source';
import type { ScanResult } from '../../../../../src/core/scan-result';
import {
  initJackalopeFromBinary,
  JACKALOPE_FORMATS,
  readJackalope,
  splitFormats,
} from '../jackalope';
import { initZxingFromBinary, readPixels } from '../wasm';

const wasm = readFileSync(join(__dirname, '../../../../../packages/jackalope/wasm/jackalope.wasm'));
const ALL = splitFormats([]).own;
const DEFAULTS = { tryInvert: true, tryDownscale: true, maxSymbols: 0 };

beforeAll(async () => {
  await initJackalopeFromBinary(wasm);
  const zxing = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await initZxingFromBinary(zxing.buffer.slice(zxing.byteOffset, zxing.byteOffset + zxing.length));
});

const draw = (bcid: string, text: string, options: object = {}) =>
  bwipjs.toBuffer({
    bcid,
    text,
    scale: 4,
    backgroundcolor: 'FFFFFF',
    paddingwidth: 12,
    paddingheight: 12,
    ...options,
  });

async function pixels(image: Sharp): Promise<ImageData> {
  const { data, info } = await image
    .flatten({ background: '#fff' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data),
    width: info.width,
    height: info.height,
  } as ImageData;
}

const read = async (image: Sharp, formats = ALL): Promise<ScanResult[]> =>
  readJackalope(await pixels(image), formats, DEFAULTS);

// Real-world payloads: [format, bwip-js encoder, text].
const CODES: [string, string, string][] = [
  ['DotCode', 'dotcode', 'LOT 7K3A EXP 2027-03-31 09:41'],
  ['HanXin', 'hanxin', '国家标准 GB/T 21049-2022'],
  ['USPSIMb', 'onecode', '0070123456712345678994107123412'],
  ['RM4SCC', 'royalmail', 'W1A1AA1AB'],
  ['KIX', 'kix', '2500GG30250'],
  ['AusPost', 'auspost', '6239549554HELLO Wor#'],
  ['JapanPost', 'japanpost', '15400233-16-4-205'],
];

it('ships the .wasm built from the C++ as it is (else: bun run build:jackalope)', () => {
  const [section] = WebAssembly.Module.customSections(new WebAssembly.Module(wasm), 'source');
  expect(Buffer.from(section!).toString()).toBe(sourceHash());
});

describe.each(CODES)('%s', (format, bcid, text) => {
  it('reads at any angle', async () => {
    const png = await draw(bcid, text);
    for (const angle of [0, 17, 90, 133, 180, 245, 270, 340]) {
      const results = await read(sharp(png).rotate(angle, { background: '#fff' }));
      expect([angle, results.map((r) => [r.format, r.text])]).toEqual([angle, [[format, text]]]);
    }
  });

  it('reads in a soft, grey, noisy picture', async () => {
    const png = await draw(bcid, text, { scale: 3 });
    const { width, height } = await sharp(png).metadata();
    const noise = { type: 'gaussian' as const, mean: 128, sigma: 12 };
    const grain = await sharp({
      create: { width: width!, height: height!, channels: 3, background: '#808080', noise },
    })
      .png()
      .toBuffer();
    const image = await sharp(png)
      .flatten({ background: '#fff' })
      .blur(0.8)
      .linear(0.45, 60)
      .composite([{ input: grain, blend: 'soft-light' }])
      .png()
      .toBuffer();
    expect((await read(sharp(image))).map((r) => r.text)).toEqual([text]);
  });

  it('is only looked for when asked', async () => {
    const png = await draw(bcid, text);
    const own = JACKALOPE_FORMATS[format as keyof typeof JACKALOPE_FORMATS];
    expect(await read(sharp(png), own)).toHaveLength(1);
    expect(await read(sharp(png), ALL & ~own)).toEqual([]);
  });
});

describe('results', () => {
  it('describes a DotCode like zxing describes its own codes', async () => {
    const [r] = await read(sharp(await draw('dotcode', 'BATCH 2026-11-30')));
    expect(r).toMatchObject({
      format: 'DotCode',
      symbology: 'DotCode',
      text: 'BATCH 2026-11-30',
      contentType: 'Text',
      hasECI: false,
      ecLevel: '',
      symbologyIdentifier: ']J0',
      sequence: null,
      isMirrored: false,
      isInverted: false,
      orientation: 0,
      lineCount: 0,
    });
    expect(r!.version).toMatch(/^\d+x\d+$/);
    expect(r!.extra).toEqual({ DataMask: expect.any(Number), Version: r!.version });
    expect(Buffer.from(r!.bytesECI).toString()).toBe(']J0BATCH 2026-11-30');
  });

  it('reads GS1 DotCode as element strings', async () => {
    const text = '(01)09521234543213(17)271231(10)ABC123(21)XYZ';
    const [r] = await read(sharp(await draw('gs1dotcode', text)));
    expect(r).toMatchObject({ text, contentType: 'GS1', symbologyIdentifier: ']J1' });
    expect(Buffer.from(r!.bytes).toString()).toBe('0109521234543213172712311' + '0ABC123\x1d21XYZ');
  });

  it('gives Han Xin its version and level', async () => {
    const [r] = await read(sharp(await draw('hanxin', '汉信码', { version: 7, eclevel: 'L3' })));
    expect(r).toMatchObject({ version: '7', ecLevel: 'L3', symbologyIdentifier: ']h0' });
    expect(r!.extra).toMatchObject({ Version: '7', ECLevel: 'L3' });
  });

  it('reads light-on-dark and mirrored matrix codes', async () => {
    for (const [, bcid, text] of CODES.slice(0, 2)) {
      const png = await draw(bcid, text);
      const opaque = sharp(png).flatten({ background: '#fff' });
      const [inverted] = await read(opaque.clone().negate({ alpha: false }));
      expect(inverted).toMatchObject({ text, isInverted: true, isMirrored: false });
      const [mirrored] = await read(opaque.clone().flop());
      expect(mirrored).toMatchObject({ text, isInverted: false, isMirrored: true });
    }
  });

  it('puts positions in image pixels, top-left first as the code is turned', async () => {
    const png = await draw('hanxin', 'EVERYCODE');
    const { width, height } = await sharp(png).metadata();
    const [upright] = await read(sharp(png));
    const [turned] = await read(sharp(png).rotate(90));
    expect(upright!.orientation).toBe(0);
    expect(turned!.orientation).toBe(90);
    upright!.position.forEach((p, i) => {
      expect(Math.abs(turned!.position[i]!.x - (height! - p.y))).toBeLessThanOrEqual(1);
      expect(Math.abs(turned!.position[i]!.y - p.x)).toBeLessThanOrEqual(1);
    });
    expect(upright!.position[1].x).toBeLessThanOrEqual(width!);
  });

  it('finds codes next to zxing’s, and honours maxSymbols', async () => {
    const qr = await draw('qrcode', 'https://github.com/Cobular/everycode');
    const dot = await draw('dotcode', 'BATCH 2026-11-30');
    const mail = await draw('onecode', '01234567094987654321');
    const sheet = sharp({ create: { width: 1000, height: 520, channels: 3, background: '#fff' } });
    const png = await sheet
      .composite([
        { input: qr, left: 20, top: 20 },
        { input: dot, left: 500, top: 40 },
        { input: mail, left: 25, top: 360 },
      ])
      .png()
      .toBuffer();
    const image = await pixels(sharp(png));
    const formats = async (options?: object) =>
      (await readPixels(image, options)).map((r) => r.format).sort();
    expect(await formats()).toEqual(['DotCode', 'QRCode', 'USPSIMb']);
    expect(await formats({ maxSymbols: 1 })).toEqual(['QRCode']);
    expect(await formats({ maxSymbols: 2 })).toHaveLength(2);
    // Only ours: zxing must not take an empty list for "everything".
    expect(await formats({ formats: ['DotCode'] })).toEqual(['DotCode']);
    expect(await formats({ formats: ['QRCode', 'USPSIMb'] })).toEqual(['QRCode', 'USPSIMb']);
  });
});

describe('wrong reads', () => {
  it('never reads a KIX short when it runs out of the picture', async () => {
    const png = await draw('kix', '2500GG30250');
    const { width, height } = await sharp(png).metadata();
    // The symbol ends 48 px before the edge. It has no checksum to tell a part from the whole.
    for (let cut = Math.round(width! * 0.4); cut <= width! - 48; cut += 3) {
      const part = sharp(png).extract({ left: 0, top: 0, width: cut, height: height! });
      expect([cut, (await read(part)).map((r) => r.text)]).toEqual([cut, []]);
    }
  });

  it('repairs a damaged DotCode and Han Xin, or reads nothing', async () => {
    for (const [, bcid, text] of CODES.slice(0, 2)) {
      const png = await draw(bcid, text);
      const { width, height } = await sharp(png).metadata();
      let read_ = 0;
      for (let i = 0; i < 24; i++) {
        const size = Math.round(width! * (0.06 + 0.012 * i));
        const input = await sharp({
          create: { width: size, height: size, channels: 3, background: i % 2 ? '#fff' : '#111' },
        })
          .png()
          .toBuffer();
        const left = Math.round(((i * 37) % 100) * 0.01 * (width! - size));
        const top = Math.round(((i * 61) % 100) * 0.01 * Math.max(0, height! - size));
        const covered = await sharp(png).composite([{ input, left, top }]).png().toBuffer();
        for (const r of await read(sharp(covered))) {
          expect(r.text).toBe(text);
          read_++;
        }
      }
      expect(read_).toBeGreaterThan(5);
    }
  });
});

describe('Han Xin modes', () => {
  // bwip-js draws only some of them, so these start from the data bits (ISO/IEC 20830).
  interface Hook {
    memory: WebAssembly.Memory;
    pixels(size: number): number;
    records(): number;
    readHanXinBits(count: number): number;
  }
  const hook = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports as unknown as Hook;
  const bits = (value: number, length: number) => value.toString(2).padStart(length, '0');

  /** Bytes as hex and encodings as "eci@start", or null when the bits make no sense. */
  function decode(stream: string): { hex: string; eci: string[] } | null {
    const at = hook.pixels(Math.max(stream.length, 4096));
    new Uint8Array(hook.memory.buffer).set(Array.from(stream, Number), at);
    if (hook.readHanXinBits(stream.length) === 0) return null;
    const record = new Int32Array(hook.memory.buffer, hook.records(), 23);
    const [bytesAt, numBytes, spansAt, numSpans] = record.subarray(9, 13);
    const spans = new Int32Array(hook.memory.buffer, spansAt, numSpans! * 3);
    return {
      hex: Buffer.from(hook.memory.buffer, bytesAt, numBytes).toString('hex'),
      eci: Array.from({ length: numSpans! }, (_, i) => `${spans[3 * i]}@${spans[3 * i + 1]}`),
    };
  }
  const gb = (text: string) => (decoded: { hex: string } | null) =>
    expect(new TextDecoder('gb18030').decode(Buffer.from(decoded!.hex, 'hex'))).toBe(text);

  it('numeric: groups of three, and the end mark gives the last group’s length', () => {
    const numeric = (groups: number[], end: number) =>
      bits(1, 4) + groups.map((g) => bits(g, 10)).join('') + bits(end, 10);
    gb('123456')(decode(numeric([123, 456], 1023)));
    gb('12345607')(decode(numeric([123, 456, 7], 1022)));
    gb('1234560')(decode(numeric([123, 456, 0], 1021)));
    // 78 cannot be one digit.
    expect(decode(numeric([123, 78], 1021))).toBeNull();
  });

  it('text: two sub-modes', () => {
    // 0-9 A-Z a-z in the first; 62 switches, 63 ends.
    const text = bits(2, 4) + [14, 47, 1, 62, 62, 2, 63].map((v) => bits(v, 6)).join('');
    gb('El12')(decode(text));
  });

  it('Chinese regions one and two, switching in between', () => {
    const region = (lead: number, trail: number, first: number) =>
      (lead - first) * 94 + (trail - 0xa1);
    // 汉 BABA and 信 D0C5 are in region one, 龘 is not; 鳎 F7A3 is in region two.
    const one = [region(0xba, 0xba, 0xb0), region(0xd0, 0xc5, 0xb0)];
    const two = [region(0xf7, 0xa3, 0xd8)];
    const stream = [...one, 4094, ...two, 4095].map((v) => bits(v, 12)).join('');
    const decoded = decode(bits(4, 4) + stream);
    expect(decoded).toEqual({ hex: 'babad0c5f7a3', eci: ['32@0'] });
    gb('汉信鳎')(decoded);
  });

  it('two-byte and four-byte GB 18030', () => {
    // 龘 is FD 93; 㐀 is 81 39 EE 39.
    const two = bits((0xfd - 0x81) * 190 + (0x93 - 0x41), 15) + bits(0x7fff, 15);
    const four = bits((0x81 - 0x81) * 12600 + 9 * 1260 + (0xee - 0x81) * 10 + 9, 21);
    gb('龘')(decode(bits(6, 4) + two));
    gb('㐀')(decode(bits(7, 4) + four));
  });

  it('ECI: applies to bytes, while Chinese characters stay GB 18030', () => {
    const bytes = (hex: string) =>
      bits(3, 4) +
      bits(hex.length / 2, 13) +
      Array.from(Buffer.from(hex, 'hex'), (b) => bits(b, 8)).join('');
    // ECI 9 is ISO 8859-7, where E1 is α.
    const eci = bits(8, 4) + bits(9, 8);
    expect(decode(eci + bytes('e1'))).toEqual({ hex: 'e1', eci: ['9@0'] });
    const chinese = bits(4, 4) + bits((0xba - 0xb0) * 94 + 0x19, 12) + bits(4095, 12);
    expect(decode(eci + bytes('e1') + chinese + bytes('e2'))).toEqual({
      hex: 'e1babae2',
      eci: ['9@0', '32@1', '9@3'],
    });
  });

  it('takes bytes without an ECI for UTF-8 or GB 18030, and for binary when they are neither', () => {
    const bytes = (data: Buffer) =>
      bits(3, 4) + bits(data.length, 13) + Array.from(data, (b) => bits(b, 8)).join('');
    expect(decode(bytes(Buffer.from('Köln 汉')))!.eci).toEqual(['26@0']);
    expect(decode(bytes(Buffer.from('babad0c5', 'hex')))!.eci).toEqual(['32@0']);
    expect(decode(bytes(Buffer.from('ff00d8e0', 'hex')))!.eci).toEqual(['899@0']);
    expect(decode(bytes(Buffer.from('plain')))!.eci).toEqual([]);
  });

  it('refuses modes it does not know and streams that stop short', () => {
    expect(decode(bits(9, 4) + bits(5, 12))).toBeNull();
    expect(decode(bits(3, 4) + bits(40, 13) + bits(65, 8))).toBeNull();
  });
});
