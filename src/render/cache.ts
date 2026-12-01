/**
 * A small LRU cache in front of `renderCode`: Library rows, the Create strip and Show code
 * draw the same codes over and over, and bwip-js takes milliseconds per symbol in Hermes.
 */
import { renderCode, toHex, type RenderInput, type RenderResult } from '@/core';

const MAX = 200;
const cache = new Map<string, RenderResult>();

export function renderKey(input: RenderInput): string {
  return JSON.stringify([
    input.format,
    input.text,
    input.bytes ? toHex(input.bytes, '') : null,
    input.options ?? null,
  ]);
}

/** `renderCode`, remembered for the last few hundred inputs. */
export function renderCached(input: RenderInput): RenderResult {
  const key = renderKey(input);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const result = renderCode(input);
  cache.set(key, result);
  if (cache.size > MAX) cache.delete(cache.keys().next().value!);
  return result;
}
