/**
 * Generates every app, splash and web icon from the mark SVGs in assets/brand/.
 *
 *   bun run icons
 *
 * The marks are black drawings on a 100 × 100 grid (the mark spans 18–82); each icon is
 * composed here as a small SVG (tile + recoloured mark) and rasterised with sharp. The PNGs
 * are committed, so this only needs re-running when the artwork or the colours change.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import sharp from 'sharp';

import { accent, accentDark } from '../src/ui/palette';

const root = join(import.meta.dirname, '..');

/** Near-black tile for the iOS dark icon. */
const darkTile = '#0D0F14';

function markBody(file: string): string {
  const svg = readFileSync(join(root, 'assets/brand', file), 'utf8').replace(
    /<!--[\s\S]*?-->/g,
    ''
  );
  const match = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg);
  if (!match) throw new Error(`${file}: no <svg> element`);
  return match[1].trim();
}

const marks = {
  full: markBody('mark-full.svg'),
  simple: markBody('mark-simple.svg'),
};

interface IconSpec {
  /** Output path, relative to the repository root. */
  out: string;
  size: number;
  mark: keyof typeof marks;
  markColor: string;
  /** Tile colour; omitted for a transparent background. */
  tile?: string;
  /** Tile corner radius on the 100-unit grid (0 = full bleed). */
  tileRadius?: number;
  /** Mark scale about the centre (1 = the artwork's own 18–82 span). */
  scale?: number;
  /** Flatten to an opaque RGB PNG (App Store icons may not have an alpha channel). */
  opaque?: boolean;
}

function composeSvg({ size, mark, markColor, tile, tileRadius = 0, scale = 1 }: IconSpec): string {
  const background = tile
    ? `<rect width="100" height="100" rx="${tileRadius}" fill="${tile}"/>`
    : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">`,
    background,
    `<g fill="${markColor}" transform="translate(50 50) scale(${scale}) translate(-50 -50)">`,
    marks[mark],
    '</g></svg>',
  ].join('');
}

/**
 * Android adaptive icons: 108 dp canvas, and only a 66 dp circle is safe from every mask.
 * The mark's farthest corner sits ~45 units from the centre, so this keeps it inside.
 */
const androidSafeScale = 33 / 108 / 0.45;
/** PWA maskable icons: the safe zone is a circle of 40% radius. */
const maskableScale = 0.8;

const specs: IconSpec[] = [
  // iOS (and the generic app icon): white mark on the accent tile.
  {
    out: 'assets/images/icon.png',
    size: 1024,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    opaque: true,
  },
  {
    out: 'assets/images/ios-icon-dark.png',
    size: 1024,
    mark: 'full',
    markColor: accentDark,
    tile: darkTile,
    opaque: true,
  },
  // Tinted: a greyscale mark on black; iOS applies the user's tint.
  {
    out: 'assets/images/ios-icon-tinted.png',
    size: 1024,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: '#000000',
    opaque: true,
  },
  // Android adaptive icon (background colour is set in app.json) and themed monochrome.
  {
    out: 'assets/images/android-icon-foreground.png',
    size: 1024,
    mark: 'full',
    markColor: '#FFFFFF',
    scale: androidSafeScale,
  },
  {
    out: 'assets/images/android-icon-monochrome.png',
    size: 1024,
    mark: 'full',
    markColor: '#FFFFFF',
    scale: androidSafeScale,
  },
  // Splash: the mark alone, the accent in light mode and its dark variant in dark mode.
  { out: 'assets/images/splash-icon.png', size: 512, mark: 'full', markColor: accent },
  { out: 'assets/images/splash-icon-dark.png', size: 512, mark: 'full', markColor: accentDark },
  // Web: favicons use the simple drawing (40 px and below), slightly enlarged to fill the tile.
  {
    out: 'public/favicon-32.png',
    size: 32,
    mark: 'simple',
    markColor: '#FFFFFF',
    tile: accent,
    tileRadius: 20,
    scale: 1.15,
  },
  {
    out: 'public/favicon-16.png',
    size: 16,
    mark: 'simple',
    markColor: '#FFFFFF',
    tile: accent,
    tileRadius: 20,
    scale: 1.15,
  },
  {
    out: 'public/apple-touch-icon.png',
    size: 180,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    opaque: true,
  },
  {
    out: 'public/icon-192.png',
    size: 192,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    tileRadius: 22,
  },
  {
    out: 'public/icon-512.png',
    size: 512,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    tileRadius: 22,
  },
  {
    out: 'public/icon-maskable-192.png',
    size: 192,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    scale: maskableScale,
    opaque: true,
  },
  {
    out: 'public/icon-maskable-512.png',
    size: 512,
    mark: 'full',
    markColor: '#FFFFFF',
    tile: accent,
    scale: maskableScale,
    opaque: true,
  },
];

for (const spec of specs) {
  let image = sharp(Buffer.from(composeSvg(spec)));
  if (spec.opaque) image = image.flatten({ background: spec.tile ?? '#000000' }).removeAlpha();
  const png = await image.png({ compressionLevel: 9 }).toBuffer();
  const out = join(root, spec.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, png);
  console.log(`${spec.out} (${spec.size}px)`);
}
