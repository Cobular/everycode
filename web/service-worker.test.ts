/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

let directory: string;
function file(path: string, content: string) {
  const target = join(directory, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function build() {
  execFileSync(process.execPath, [resolve('scripts/build-service-worker.mjs'), directory]);
  return readFileSync(join(directory, 'sw.js'), 'utf8');
}

function loadWorker(source: string) {
  const listeners = new Map<string, (event: { waitUntil: jest.Mock }) => void>();
  const cache = { addAll: jest.fn().mockResolvedValue(undefined) };
  const caches = {
    open: jest.fn().mockResolvedValue(cache),
    keys: jest.fn().mockResolvedValue([]),
    delete: jest.fn().mockResolvedValue(true),
  };
  const self = {
    addEventListener: (name: string, listener: (event: { waitUntil: jest.Mock }) => void) =>
      listeners.set(name, listener),
    skipWaiting: jest.fn().mockResolvedValue(undefined),
    clients: { claim: jest.fn().mockResolvedValue(undefined) },
  };
  class WorkerRequest extends Request {
    constructor(url: string, init: RequestInit) {
      super(new URL(url, 'https://everycode.example'), init);
    }
  }
  const manifest = runInNewContext(`${source}\n({ CACHE, PRECACHE })`, {
    self,
    caches,
    Request: WorkerRequest,
  }) as { CACHE: string; PRECACHE: string[] };
  function dispatch(name: string): Promise<void> {
    const event = { waitUntil: jest.fn() };
    listeners.get(name)!(event);
    return event.waitUntil.mock.calls[0][0];
  }
  return { ...manifest, cache, caches, self, dispatch };
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'everycode-precache-'));
  file('index.html', '<script src="/_expo/static/js/web/entry-123.js"></script>');
  file('_expo/static/js/web/entry-123.js', 'app');
  file('_expo/static/js/web/[id]-789.js', 'detail route');
  file('_expo/static/js/web/worker-456.js', 'sqlite worker');
  file('assets/jackalope.wasm', 'jackalope wasm');
  file('assets/sqlite.wasm', 'sqlite wasm');
  file('assets/zxing.wasm', 'reader wasm');
  file('assets/font #1.ttf', 'font');
  file('manifest.webmanifest', '{"start_url":"/"}');
  file('icon-192.png', 'icon');
});

afterEach(() => rmSync(directory, { recursive: true, force: true }));

it('precaches the shell and all exported dependencies, not the worker or debug metadata', () => {
  file('metadata.json', '{}');
  file('_expo/static/js/web/entry-123.js.map', '{}');
  const worker = loadWorker(build());
  expect(worker.PRECACHE).toEqual([
    '/_expo/static/js/web/[id]-789.js',
    '/_expo/static/js/web/entry-123.js',
    '/_expo/static/js/web/worker-456.js',
    '/assets/font%20%231.ttf',
    '/assets/jackalope.wasm',
    '/assets/sqlite.wasm',
    '/assets/zxing.wasm',
    '/icon-192.png',
    '/',
    '/manifest.webmanifest',
  ]);
});

it('is reproducible and revises the worker when unhashed shell or asset contents change', () => {
  const first = build();
  expect(build()).toBe(first);
  file('index.html', '<title>New deployment</title>');
  const second = build();
  expect(loadWorker(second).CACHE).not.toBe(loadWorker(first).CACHE);
  file('icon-192.png', 'new icon');
  expect(loadWorker(build()).CACHE).not.toBe(loadWorker(second).CACHE);
});

it('waits for the entire precache before activating, bypassing stale HTTP cache entries', async () => {
  const worker = loadWorker(build());
  let finish!: () => void;
  worker.cache.addAll.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  const installing = worker.dispatch('install');
  await Promise.resolve();
  expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  expect(worker.caches.open).toHaveBeenCalledWith(worker.CACHE);
  const requests = worker.cache.addAll.mock.calls[0][0] as Request[];
  expect(requests.map((request) => new URL(request.url).pathname)).toEqual(worker.PRECACHE);
  expect(requests.every((request) => request.cache === 'reload')).toBe(true);
  finish();
  await installing;
  expect(worker.self.skipWaiting).toHaveBeenCalledTimes(1);
});

it('rejects an incomplete install without activating or deleting the previous deployment', async () => {
  const worker = loadWorker(build());
  worker.cache.addAll.mockRejectedValue(new Error('Missing boot bundle'));
  await expect(worker.dispatch('install')).rejects.toThrow('Missing boot bundle');
  expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  expect(worker.caches.delete).not.toHaveBeenCalled();
  expect(worker.self.clients.claim).not.toHaveBeenCalled();
});

it('removes only old Everycode caches on activation, including the legacy runtime cache', async () => {
  const worker = loadWorker(build());
  worker.caches.keys.mockResolvedValue(['everycode-v1', 'everycode-old', worker.CACHE, 'other']);
  await worker.dispatch('install');
  await worker.dispatch('activate');
  expect(worker.caches.delete.mock.calls).toEqual([['everycode-v1'], ['everycode-old']]);
  expect(worker.self.clients.claim).toHaveBeenCalledTimes(1);
});
