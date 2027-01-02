/**
 * Compiles Jackalope to the .wasm the web app loads, wasm/jackalope.wasm. The file is
 * committed, so this only needs re-running when the C++ changes; a jest test says when that was
 * forgotten.
 *
 *   bun run build:jackalope
 *
 * Needs an LLVM clang with the wasm32 target and its linker, which Apple's clang is not:
 * `brew install llvm lld`. CLANG and WASM_LD override where they are looked for.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { packageRoot, sourceHash, wasmSources, withCustomSection } from './wasm-source';

const out = join(packageRoot, 'wasm', 'jackalope.wasm');

function run(command: string, args: string[]): { ok: boolean; output: string } {
  const r = spawnSync(command, args, { encoding: 'utf8' });
  return { ok: r.status === 0, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function findTool(what: string, candidates: (string | undefined)[], works: (c: string) => boolean) {
  const found = candidates.find((c) => c !== undefined && works(c));
  if (!found) throw new Error(`No ${what} found. Try: brew install llvm lld`);
  return found;
}

const clang = findTool(
  'clang with the wasm32 target',
  [
    process.env.CLANG,
    'clang++',
    '/opt/homebrew/opt/llvm/bin/clang++',
    '/usr/local/opt/llvm/bin/clang++',
  ],
  (c) => run(c, ['--print-targets']).output.includes('wasm32')
);
const linker = findTool(
  'WebAssembly linker',
  [
    process.env.WASM_LD,
    'wasm-ld',
    '/opt/homebrew/opt/lld/bin/wasm-ld',
    '/usr/local/opt/lld/bin/wasm-ld',
  ],
  (c) => run(c, c.endsWith('rust-lld') ? ['-flavor', 'wasm', '--version'] : ['--version']).ok
);

const work = mkdtempSync(join(tmpdir(), 'jackalope-wasm-'));
try {
  const objects = wasmSources()
    .filter((file) => file.endsWith('.cpp'))
    .map((file) => {
      const object = join(work, `${basename(file, '.cpp')}-${basename(join(file, '..'))}.o`);
      const r = run(clang, [
        '--target=wasm32',
        '-std=c++20',
        '-O3',
        // Halves the cost of an empty frame. Every browser since Safari 16.4 (March 2023) has it.
        '-msimd128',
        '-nostdlib',
        '-fno-exceptions',
        '-fno-rtti',
        // Core.cpp defines memcpy and memset: don't let their loops become calls to themselves.
        ...(basename(file) === 'Core.cpp' ? ['-fno-builtin'] : []),
        '-Wall',
        '-Wextra',
        '-Werror',
        `-I${join(packageRoot, 'src')}`,
        '-c',
        join(packageRoot, file),
        '-o',
        object,
      ]);
      if (!r.ok) throw new Error(`${file}:\n${r.output}`);
      return object;
    });
  const linked = join(work, 'jackalope.wasm');
  const r = run(linker, [
    ...(linker.endsWith('rust-lld') ? ['-flavor', 'wasm'] : []),
    '--no-entry',
    '--strip-all',
    '-O2',
    '-z',
    'stack-size=262144',
    ...objects,
    '-o',
    linked,
  ]);
  if (!r.ok) throw new Error(r.output);
  const bytes = withCustomSection(readFileSync(linked), 'source', sourceHash());
  writeFileSync(out, bytes);
  console.log(`Wrote ${out} (${(bytes.length / 1024).toFixed(1)} KiB)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
