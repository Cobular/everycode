/** Pictures that hold none of Jackalope's codes: for timing, and to catch false reads. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import sharp from 'sharp';

import { luminance } from './corpus';

const WIDTH = 1280;
const HEIGHT = 720;

export interface Frame {
  name: string;
  width: number;
  height: number;
  data: Uint8Array;
}

/** Numbers that are the same on every run. */
function random(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

const draw = (name: string, value: (x: number, y: number) => number): Frame => ({
  name,
  width: WIDTH,
  height: HEIGHT,
  data: Uint8Array.from({ length: WIDTH * HEIGHT }, (_, i) =>
    Math.min(255, Math.max(0, value(i % WIDTH, Math.floor(i / WIDTH))))
  ),
});

async function textPage(): Promise<Uint8Array> {
  const words =
    'The quick brown fox jumps over the lazy dog, 1234567890 illi lllll IIII |||| Pack my box with five dozen liquor jugs. ';
  const lines: string[] = [];
  for (let y = 20, i = 0; y < HEIGHT; i++) {
    const size = [11, 16, 26][i % 3]!;
    lines.push(
      `<text x="8" y="${y}" font-size="${size}">${words.repeat(4).slice((i * 7) % 40)}</text>`
    );
    y += size * 1.25;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" font-family="Helvetica, Arial, sans-serif" fill="#1e1e1e">${lines.join('')}</svg>`;
  return (await luminance(sharp(Buffer.from(svg)).flatten({ background: '#ebebeb' }))).data;
}

/** What a camera sees when there is no code: from an empty wall to the worst case, halftone. */
export async function cameraFrames(): Promise<Frame[]> {
  const noise = random(1);
  const page = await textPage();
  const coarse = Buffer.from(Array.from({ length: 160 * 90 }, () => 128 + 40 * noise()));
  const clouds = await luminance(
    sharp(coarse, { raw: { width: 160, height: 90, channels: 1 } }).resize(WIDTH, HEIGHT)
  );
  return [
    draw('blank wall', () => 200 + 2 * noise()),
    draw('soft shapes', (x, y) => clouds.data[y * WIDTH + x]! + 8 * noise()),
    draw('page of text', (x, y) => page[y * WIDTH + x]! + 3 * noise()),
    draw('pure noise', () => 128 + 40 * noise()),
    draw(
      'halftone print',
      (x, y) => 150 + 60 * Math.sin(x / 1.1) * Math.sin(y / 1.1 + x * 0.03) + 6 * noise()
    ),
  ];
}

/** Every other kind of barcode, from the zxing test sheet. */
export async function otherCodes(ours: ReadonlySet<string>): Promise<Frame[]> {
  const folder = join(import.meta.dirname, '../../../modules/zxing/fixtures');
  // Not imported: fixtures.ts asks Metro for its images.
  const list = readFileSync(join(folder, 'fixtures.ts'), 'utf8');
  const formats = new Map(
    Array.from(list.matchAll(/ id: '([^']+)',[^]*?\bformat: '([^']+)'/g), (m) => [m[1], m[2]])
  );
  const names = readdirSync(folder).filter((f) => f.endsWith('.png'));
  return Promise.all(
    names
      .filter((file) => {
        const format = formats.get(file.replace('.png', ''));
        if (format === undefined) throw new Error(`${file} is not in fixtures.ts`);
        return !ours.has(format);
      })
      .map(async (file) => ({ name: file, ...(await luminance(sharp(join(folder, file)))) }))
  );
}

/** Writes frames for bench.cpp and returns its arguments. */
export const writeFrames = (folder: string, frames: readonly Frame[]): string[] =>
  frames.map((f, i) => {
    const file = join(folder, `frame-${i}.gray`);
    writeFileSync(file, f.data);
    return `${f.width}x${f.height}:${file}`;
  });
