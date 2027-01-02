// Ties wasm/jackalope.wasm to the C++ it was built from: the build stores a hash
// of the sources in the file, and a jest test compares it with the sources as they are.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const packageRoot = join(__dirname, '..');

/** Every C++ file that goes into the .wasm, relative to the package. */
export function wasmSources(): string[] {
  return ['src', 'wasm'].flatMap((folder) =>
    readdirSync(join(packageRoot, folder))
      .filter((name) => /\.[ch]pp$/.test(name))
      .sort()
      .map((name) => `${folder}/${name}`)
  );
}

export function sourceHash(): string {
  const hash = createHash('sha256');
  for (const file of wasmSources()) {
    hash.update(file).update('\0');
    hash.update(readFileSync(join(packageRoot, file), 'utf8').replace(/\r\n/g, '\n')).update('\0');
  }
  return hash.digest('hex');
}

function leb128(value: number): number[] {
  const out: number[] = [];
  do {
    const more = value > 0x7f;
    out.push((value & 0x7f) | (more ? 0x80 : 0));
    value >>>= 7;
  } while (value > 0);
  return out;
}

/** Appends a custom section (id 0) holding `text`. */
export function withCustomSection(wasm: Uint8Array, name: string, text: string): Uint8Array {
  const encode = (s: string) => [...new TextEncoder().encode(s)];
  const body = [...leb128(name.length), ...encode(name), ...encode(text)];
  return Uint8Array.from([...wasm, 0, ...leb128(body.length), ...body]);
}
