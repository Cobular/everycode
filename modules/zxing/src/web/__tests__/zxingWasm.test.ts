/**
 * Smoke test of the real zxing-wasm reader: decodes bwip-js generated PNGs in Node, with the
 * .wasm read from node_modules. Nothing may touch the network.
 *
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import bwipjs from 'bwip-js/node';
import sharp from 'sharp';

import { ZXING_FIXTURES } from '../../../fixtures/fixtures';
import { initJackalopeFromBinary } from '../jackalope';
import { initZxingFromBinary, readEncoded, readPixels } from '../wasm';

const fixturesDir = join(__dirname, '..', '..', '..', 'fixtures');
const wasmPath = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'node_modules',
  'zxing-wasm',
  'dist',
  'reader',
  'zxing_reader.wasm'
);

const jackalopePath = join(__dirname, '../../../../../packages/jackalope/wasm/jackalope.wasm');

/** An image file as the pixels a browser would hand over. */
async function pixelsOf(png: Uint8Array): Promise<ImageData> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  return pixels as ImageData;
}

const fetchSpy = jest.fn(() => Promise.reject(new Error('network access in a test')));

beforeAll(async () => {
  globalThis.fetch = fetchSpy as unknown as typeof fetch;
  const bytes = readFileSync(wasmPath);
  await initZxingFromBinary(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  await initJackalopeFromBinary(readFileSync(jackalopePath));
});

afterAll(() => {
  // The reader loaded and decoded everything without a single fetch: no CDN.
  expect(fetchSpy).not.toHaveBeenCalled();
});

describe('the web reader reads every fixture once, like the native reader', () => {
  it.each(ZXING_FIXTURES.map((f) => [f.id, f] as const))('%s', async (_id, fixture) => {
    const png = readFileSync(join(fixturesDir, `${fixture.id}.png`));
    const results = await readPixels(await pixelsOf(png), fixture.options);
    // One code, one result: no second read without its add-on, no shadow reads, and nothing
    // extra from Jackalope, which runs after zxing.
    expect(results.map((r) => r.text)).toEqual([fixture.text]);
    const [first] = results;
    expect(first!.format).toBe(fixture.format);
    expect(first!.text).toBe(fixture.text);
    if (fixture.contentType) expect(first!.contentType).toBe(fixture.contentType);
    if (fixture.hasECI !== undefined) expect(first!.hasECI).toBe(fixture.hasECI);
    expect(first!.bytes.length).toBeGreaterThan(0);
  });
});

describe('photographed codes', () => {
  it('reads a paperback’s blurred price add-on (second pass) and returns the code once', async () => {
    // Camera photo of ISBN 978-0-06-293606-6 with its 53200 price add-on: zxing's first pass
    // reads the add-on on only 2 of ~100 scan lines and keeps the bare ISBN.
    const png = readFileSync(join(fixturesDir, 'photos', 'isbn-addon-blurred.png'));
    const results = await readEncoded(new Uint8Array(png));
    expect(results.map((r) => r.text)).toEqual(['9780062936066 53200']);
    expect(results[0]!.extra).toMatchObject({ EanAddOn: '53200' });
  });
});

describe('zxing-wasm ScanResult fields', () => {
  it('keeps raw bytes, ECI bytes, symbol metadata and extra for an ECI QR code', async () => {
    const png = readFileSync(join(fixturesDir, 'qr-code-eci.png'));
    const [r] = await readEncoded(new Uint8Array(png));
    expect(r).toMatchObject({
      format: 'QRCode',
      symbology: 'QRCode',
      text: 'Grüße aus Köln',
      contentType: 'Text',
      hasECI: true,
      ecLevel: 'Q',
      version: '2',
      symbologyIdentifier: ']Q1',
      sequence: null,
      isMirrored: false,
      isInverted: false,
      orientation: 0,
      extra: { DataMask: 1, Version: '2', ECLevel: 'Q' },
    });
    expect(Buffer.from(r!.bytes).toString('utf8')).toBe('Grüße aus Köln');
    // bytesECI: the ECI-aware identifier "]Q2", then the ECI 26 (UTF-8) designator.
    expect(Buffer.from(r!.bytesECI).toString('latin1').startsWith(']Q2\\000026')).toBe(true);
    expect(r!.position[0]).toEqual({ x: 48, y: 48 });
  });

  it('finds every code in an image, with each one’s position', async () => {
    const qr = await bwipjs.toBuffer({
      bcid: 'qrcode',
      text: 'https://github.com/Cobular/everycode',
      scale: 4,
    });
    const ean = await bwipjs.toBuffer({
      bcid: 'ean13',
      text: '9780141036144',
      scale: 3,
      height: 20,
    });
    const dm = await bwipjs.toBuffer({ bcid: 'datamatrix', text: 'EVERYCODE-0042', scale: 6 });
    const sheet = await sharp({
      create: { width: 1200, height: 500, channels: 3, background: '#ffffff' },
    })
      .composite([
        { input: qr, left: 60, top: 60 },
        { input: ean, left: 450, top: 120 },
        { input: dm, left: 900, top: 80 },
      ])
      .png()
      .toBuffer();

    const results = await readEncoded(new Uint8Array(sheet));
    const byFormat = Object.fromEntries(results.map((r) => [r.format, r]));
    expect(Object.keys(byFormat).sort()).toEqual(['DataMatrix', 'EAN13', 'QRCode']);
    expect(byFormat.QRCode!.text).toBe('https://github.com/Cobular/everycode');
    expect(byFormat.EAN13!.text).toBe('9780141036144');
    expect(byFormat.DataMatrix!.text).toBe('EVERYCODE-0042');
    // Each symbol's top-left corner falls where it was drawn.
    expect(byFormat.QRCode!.position[0].x).toBeLessThan(450);
    expect(byFormat.EAN13!.position[0].x).toBeGreaterThanOrEqual(450);
    expect(byFormat.DataMatrix!.position[0].x).toBeGreaterThanOrEqual(900);
  });

  it('honours a format filter', async () => {
    const png = readFileSync(join(fixturesDir, 'qr-code.png'));
    expect(await readEncoded(new Uint8Array(png), { formats: ['EAN13'] })).toEqual([]);
  });
});

describe('zxing-wasm never falls back to its CDN', () => {
  it('refuses to read before our own .wasm is loaded', async () => {
    // zxing-wasm would otherwise instantiate itself with its jsDelivr default.
    let fresh: typeof import('../wasm') | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fresh = require('../wasm');
    });
    await expect(fresh!.readEncoded(new Uint8Array(8))).rejects.toThrow(/before it was loaded/);
  });
});
