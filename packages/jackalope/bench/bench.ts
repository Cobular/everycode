/**
 * Jackalope's test bench: how often it reads, whether it ever reads wrong, and how long it takes.
 *
 *   bun run bench:jackalope                     everything, against baseline.json
 *   bun run bench:jackalope reads dotcode       one family, or one code ("postal/kix"), in full
 *   bun run bench:jackalope false               reads in pictures that hold none of its codes
 *   bun run bench:jackalope speed               time per camera frame, next to zxing
 *   bun run bench:jackalope --update            saves the results as the new baseline
 *   bun run bench:jackalope --sanitize          also checks every memory access (slow)
 *
 * It compiles the C++ with `clang++` (or $CXX). Exits with 1 if anything reads wrong that the
 * baseline does not know of.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { READABLE_BARCODE_FORMATS } from 'zxing-wasm/reader';

import {
  initJackalopeFromBinary,
  JACKALOPE_FORMATS,
  readJackalope,
  splitFormats,
} from '../../../modules/zxing/src/web/jackalope';
import { initZxingFromBinary, readPixels } from '../../../modules/zxing/src/web/wasm';
import { FAMILIES, writeCorpus } from './corpus';
import { cameraFrames, otherCodes, writeFrames } from './frames';

const here = import.meta.dirname;
const baselineFile = join(here, 'baseline.json');

interface Results {
  /** Reads out of `tries`, by condition and code. */
  reads: Record<string, Record<string, number>>;
  /** Codes read as something they are not, by condition and code. */
  wrong: Record<string, number>;
}
interface Baseline extends Results {
  tries: number;
}

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [mode = 'all', only = ''] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const sanitize = flags.includes('--sanitize');
const update = flags.includes('--update');
const TRIES = sanitize ? 1 : 8;
if (
  !['all', 'reads', 'false', 'speed'].includes(mode) ||
  flags.some((f) => f !== '--sanitize' && f !== '--update') ||
  (update && (only !== '' || sanitize))
) {
  console.error(readFileSync(import.meta.filename, 'utf8').split('*/')[0]);
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'jackalope-bench-'));
let failed = false;

function run(command: string, args: string[]): string {
  const r = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${command} failed:\n${r.stderr || r.error}`);
  return r.stdout;
}

const binary = join(work, 'bench');
const bench = (...args: string[]) =>
  run(binary, args)
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));

function compile() {
  const source = join(here, '..', 'src');
  run(process.env.CXX ?? 'clang++', [
    '-std=c++20',
    '-O3',
    ...(sanitize ? ['-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all'] : []),
    '-pthread',
    `-I${source}`,
    join(here, 'bench.cpp'),
    ...readdirSync(source)
      .filter((f) => f.endsWith('.cpp'))
      .map((f) => join(source, f)),
    '-o',
    binary,
  ]);
}

const formatName = (bit: string) =>
  Object.entries(JACKALOPE_FORMATS).find(([, value]) => value === Number(bit))?.[0] ?? bit;
const printable = (hex: string) =>
  JSON.stringify(hex === '-' ? '' : Buffer.from(hex, 'hex').toString('latin1'));

async function measureReads(): Promise<Results> {
  const results: Results = { reads: {}, wrong: {} };
  for (const [kind, condition, code, ...rest] of bench(
    'reads',
    await writeCorpus(work, only),
    String(TRIES)
  )) {
    const key = `${condition}: ${code}`;
    if (kind === 'read') (results.reads[condition!] ??= {})[code!] = Number(rest[0]);
    if (kind === 'wrong') {
      results.wrong[key] = (results.wrong[key] ?? 0) + 1;
      console.log(`  wrong read, ${key}: ${formatName(rest[0]!)} ${printable(rest[1]!)}`);
    }
    if (kind === 'misplaced') {
      failed = true;
      console.log(`  ${key}: corners, mirroring or colours wrong (off by ${rest[0]} px)`);
    }
  }
  return results;
}

const percent = (reads: number[], tries: number) =>
  reads.length === 0
    ? '–'
    : `${Math.round((100 * reads.reduce((a, b) => a + b, 0)) / reads.length / tries)}`;

function table(header: string[], rows: string[][]) {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  for (const row of [header, ...rows]) {
    console.log(
      row.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('  ')
    );
  }
}

const sortedByName = <T>(record: Record<string, T>) =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));

function reportReads({ reads, wrong }: Results) {
  const codes = [...new Set(Object.values(reads).flatMap((r) => Object.keys(r)))].sort();
  // All codes: one column per family. Fewer: one per code.
  const columns: [string, string[]][] = only
    ? codes.map((c) => [c.slice(c.indexOf('/') + 1), [c]])
    : FAMILIES.map((f) => [f, codes.filter((c) => c.startsWith(`${f}/`))]);
  console.log(`\nCodes read, in % of ${TRIES} tries each`);
  table(
    ['', ...columns.map(([name]) => name)],
    Object.entries(reads)
      .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
      .map(([condition, byCode]) => [
        condition,
        ...columns.map(([, names]) =>
          percent(
            names.flatMap((n) => byCode[n] ?? []),
            TRIES
          )
        ),
      ])
  );

  if (update) {
    const baseline: Baseline = {
      tries: TRIES,
      wrong: sortedByName(wrong),
      reads: sortedByName(
        Object.fromEntries(Object.entries(reads).map(([c, byCode]) => [c, sortedByName(byCode)]))
      ),
    };
    writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log('\nSaved as the new baseline.');
    return;
  }
  const baseline: Baseline | null = existsSync(baselineFile)
    ? JSON.parse(readFileSync(baselineFile, 'utf8'))
    : null;
  for (const [key, count] of Object.entries(wrong)) {
    if (count > (baseline?.wrong[key] ?? 0)) {
      failed = true;
      console.log(`New wrong reads, ${key}: ${count}`);
    }
  }
  if (baseline?.tries !== TRIES) return;
  const changes = Object.entries(reads).flatMap(([condition, byCode]) =>
    Object.entries(byCode).flatMap(([code, now]) => {
      const before = baseline.reads[condition]?.[code];
      return before === undefined || before === now
        ? []
        : [{ text: `  ${condition}: ${code} ${before} → ${now}`, by: now - before }];
    })
  );
  const total = changes.reduce((sum, c) => sum + c.by, 0);
  console.log(
    changes.length === 0
      ? '\nSame as the baseline.'
      : `\nAgainst the baseline: ${total >= 0 ? '+' : ''}${total} reads, in tries of ${TRIES}:`
  );
  for (const { text } of changes.sort((a, b) => a.by - b.by)) console.log(text);
}

async function checkFalseReads() {
  const frames = [
    ...(await cameraFrames()),
    ...(await otherCodes(new Set(Object.keys(JACKALOPE_FORMATS)))),
  ];
  const files = writeFrames(work, frames);
  const lines = bench('false', sanitize ? '4' : '24', ...files);
  const reads = lines.filter(([kind]) => kind === 'false');
  console.log(`\nFalse reads: ${reads.length} in ${lines.length - reads.length} pictures`);
  for (const [, file, attempt, format, hex] of reads) {
    failed = true;
    const name = frames[files.indexOf(file!)]!.name;
    console.log(`  ${name} #${attempt}: ${formatName(format!)} ${printable(hex!)}`);
  }
}

async function measureSpeed() {
  const require = (await import('node:module')).createRequire(import.meta.url);
  const zxing = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await initZxingFromBinary(new Uint8Array(zxing).buffer);
  await initJackalopeFromBinary(readFileSync(join(here, '..', 'wasm', 'jackalope.wasm')));
  const time = async (times: number, read: () => unknown) => {
    const all: number[] = [];
    for (let i = 0; i < times; i++) {
      const start = performance.now();
      await read();
      all.push(performance.now() - start);
    }
    return all.sort((a, b) => a - b)[times >> 1]!;
  };
  const frames = await cameraFrames();
  const native = bench('speed', ...writeFrames(work, frames)).map(([, ms]) => Number(ms));
  const options = { tryInvert: true, tryDownscale: true, maxSymbols: 0 };
  const rows: string[][] = [];
  for (const [i, { name, width, height, data }] of frames.entries()) {
    const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
    data.forEach((v, k) => rgba.fill(v, 4 * k, 4 * k + 3));
    const image = { data: rgba, width, height, colorSpace: 'srgb' } as ImageData;
    const web = await time(15, () => readJackalope(image, splitFormats([]).own, options));
    const other = await time(7, () =>
      readPixels(image, { formats: [...READABLE_BARCODE_FORMATS] })
    );
    rows.push([name, native[i]!.toFixed(1), web.toFixed(1), other.toFixed(1)]);
  }
  console.log('\nMilliseconds per 1280 × 720 frame without a code');
  table(['', 'native', 'web', 'zxing (web)'], rows);
}

try {
  compile();
  if (mode === 'all' || mode === 'reads') reportReads(await measureReads());
  if (mode === 'all' || mode === 'false') await checkFalseReads();
  if ((mode === 'all' || mode === 'speed') && !sanitize) await measureSpeed();
} finally {
  rmSync(work, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
