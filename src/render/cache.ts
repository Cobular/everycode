/**
 * A small LRU cache in front of `renderCode`: Library rows, the Create strip and Show code
 * draw the same codes over and over, and bwip-js takes tens of milliseconds per symbol in
 * Hermes. Screens draw through `renderForDisplay`, which runs bwip-js once per code however
 * many sizes and quiet-zone settings it is shown at, and `renderLater`, which keeps that work
 * out of the frame a list row or a screen first appears in.
 */
import { renderCode, toHex, type RenderInput, type RenderResult } from '@/core';

const MAX = 300;
const cache = new Map<string, RenderResult>();

export function renderKey(input: RenderInput): string {
  return JSON.stringify([
    input.format,
    input.text,
    input.bytes ? toHex(input.bytes, '') : null,
    input.options ?? null,
    input.scanned ?? false,
  ]);
}

function remember(key: string, result: RenderResult): RenderResult {
  cache.delete(key);
  cache.set(key, result);
  if (cache.size > MAX) cache.delete(cache.keys().next().value!);
  return result;
}

/** `renderCode`, remembered for the last few hundred inputs. */
export function renderCached(input: RenderInput): RenderResult {
  const key = renderKey(input);
  const hit = cache.get(key);
  if (hit) return remember(key, hit);
  return remember(key, renderCode(input));
}

// ---------------------------------------------------------------------------------------------
// Display

const DISPLAY = 'display:';

/** The same drawing with its quiet zone cropped away, by moving the SVG's viewBox. */
function withoutQuietZone(full: RenderResult): RenderResult {
  if (!full.ok) return full;
  const o = full.bwipOptions;
  const padX = Number(o.paddingleft ?? 0);
  const padY = Number(o.paddingtop ?? 0);
  const width = full.width - padX - Number(o.paddingright ?? 0);
  const height = full.height - padY - Number(o.paddingbottom ?? 0);
  if ((padX === 0 && padY === 0) || width <= 0 || height <= 0) return full;
  const svg = full.svg
    .replace(/viewBox="[^"]*"/, `viewBox="${padX} ${padY} ${width} ${height}"`)
    .replace('<rect width="100%"', `<rect x="${padX}" y="${padY}" width="100%"`);
  return { ...full, svg, width, height };
}

function displayParts(input: RenderInput): { full: RenderInput; crop: boolean } {
  // The quiet zone is left out of what is drawn, so every setting shares one drawing.
  const { quietZone, ...options } = input.options ?? {};
  return { full: { ...input, options }, crop: quietZone === false };
}

/**
 * A code as a screen shows it. A thumbnail without its quiet zone is the full drawing cropped,
 * so a code is drawn once for its Library row, Detail and Show code.
 */
export function renderForDisplay(input: RenderInput): RenderResult {
  const key = DISPLAY + renderKey(input);
  const hit = cache.get(key);
  if (hit) return remember(key, hit);
  const { full, crop } = displayParts(input);
  const drawn = renderCached(full);
  return remember(key, crop ? withoutQuietZone(drawn) : drawn);
}

/** `renderForDisplay`'s result if it is already drawn, without drawing it. */
export function peekDisplay(input: RenderInput): RenderResult | undefined {
  return cache.get(DISPLAY + renderKey(input));
}

// ---------------------------------------------------------------------------------------------
// Drawing later

interface Job {
  input: RenderInput;
  done: Set<(result: RenderResult) => void>;
}

const jobs = new Map<string, Job>();
let running = false;

function runNext() {
  const next = jobs.entries().next();
  if (next.done) {
    running = false;
    return;
  }
  const [key, job] = next.value;
  jobs.delete(key);
  if (job.done.size > 0) {
    const result = renderForDisplay(job.input);
    job.done.forEach((done) => done(result));
  }
  // One code per turn of the event loop, so touches and frames get in between.
  setTimeout(runNext, 0);
}

/**
 * Draws a code after the current work, one code at a time. Calls back with the result; the
 * function returned cancels (a row scrolled away before its turn).
 */
export function renderLater(input: RenderInput, done: (result: RenderResult) => void): () => void {
  const key = renderKey(input);
  let job = jobs.get(key);
  if (!job) {
    job = { input, done: new Set() };
    jobs.set(key, job);
  }
  job.done.add(done);
  if (!running) {
    running = true;
    setTimeout(runNext, 0);
  }
  const queued = job;
  return () => {
    queued.done.delete(done);
  };
}
