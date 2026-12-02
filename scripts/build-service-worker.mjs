import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2] ?? 'dist';
const worker = await readFile(new URL('../web/service-worker.js', import.meta.url), 'utf8');

async function filesIn(relative = '') {
  const entries = await readdir(join(directory, relative), { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(relative, entry.name);
      return entry.isDirectory() ? filesIn(path) : path;
    })
  );
  return files.flat();
}

// Include lazy bundles, SQLite's worker, both WASM engines and fonts, not just index.html's
// script tags. The worker itself and export/debug metadata are not app dependencies.
const files = (await filesIn())
  .filter((file) => !['sw.js', 'metadata.json'].includes(file) && !file.endsWith('.map'))
  .sort();
if (!files.includes('index.html')) throw new Error(`No index.html in ${directory}`);

const revision = createHash('sha256').update(worker);
const urls = [];
for (const file of files) {
  // Match browser URL serialization, including Expo's literal [id] chunk names.
  const url = new URL('https://everycode.invalid');
  url.pathname = file === 'index.html' ? '/' : `/${file.replace(/\\/g, '/').replace(/%/g, '%25')}`;
  revision
    .update(url.pathname)
    .update('\0')
    .update(await readFile(join(directory, file)))
    .update('\0');
  urls.push(url.pathname);
}

const name = `everycode-${revision.digest('hex')}`;
await writeFile(
  join(directory, 'sw.js'),
  `const CACHE = ${JSON.stringify(name)};\nconst PRECACHE = ${JSON.stringify(urls)};\n${worker}`
);
console.log(`Precache: ${urls.length} files (${name})`);
