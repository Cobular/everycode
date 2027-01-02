/** Reads codes in tests with the web app's engines: zxing-wasm and Jackalope. */
import { readFileSync } from 'node:fs';

import sharp from 'sharp';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

import {
  initJackalopeFromBinary,
  readJackalope,
  splitFormats,
} from '../../modules/zxing/src/web/jackalope';

export async function initTestReaders(): Promise<void> {
  const zxing = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await prepareZXingModule({
    overrides: { wasmBinary: zxing as unknown as ArrayBuffer },
    fireImmediately: true,
  });
  await initJackalopeFromBinary(
    readFileSync(require.resolve('../../packages/jackalope/wasm/jackalope.wasm'))
  );
}

/** The first code in a PNG. `format` is a registry entry's reader name; without it, zxing's. */
export async function readPng(png: Uint8Array, format?: string | null) {
  const own = format ? splitFormats([format]).own : 0;
  if (own === 0) {
    return (await readBarcodes(png, { tryHarder: true, textMode: 'Plain' }))[0];
  }
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const image = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const options = { tryInvert: true, tryDownscale: true, maxSymbols: 0 };
  return readJackalope(image, own, options)[0];
}
