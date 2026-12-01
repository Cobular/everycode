/**
 * @jest-environment node
 */
import {
  codeIdentity,
  editorFromCode,
  formatToRemember,
  newEditor,
  saveRequest,
  setField,
  setFormat,
  setPayload,
  startingFormat,
  utf8Decode,
  type EditorState,
  type SaveRequest,
} from '../core';
import { GS1_128_SCAN, WIFI_SCAN } from '../core/test-fixtures';
import { formatMemory, KeyValueStore } from './kv';
import { nodeSqliteDriver } from './node-sqlite-driver';
import { SCHEMA_VERSION } from './schema';
import { CodeStore } from './store';

const T0 = new Date(2026, 10, 30, 12, 0).getTime();

async function setup() {
  const db = nodeSqliteDriver();
  let seq = 0;
  const store = await CodeStore.open(db, { now: () => T0, newId: () => `id${++seq}` });
  const kv = await KeyValueStore.open(db);
  return { db, store, kv };
}

async function save(store: CodeStore, state: EditorState, action: 'save' | 'save-as-copy') {
  const req: SaveRequest = saveRequest(state, action);
  if (!req.ok) throw new Error(req.message);
  return req.kind === 'save'
    ? store.saveCreated({ ...req.input, ...(req.id ? { id: req.id } : {}) })
    : store.saveAsCopy(req.sourceId, req.input);
}

describe('KeyValueStore', () => {
  it('stores JSON values without touching the library schema', async () => {
    const { db, kv } = await setup();
    expect(await kv.get('missing')).toBeUndefined();
    await kv.set('a', { n: 1 });
    await kv.set('a', { n: 2 });
    expect(await kv.get('a')).toEqual({ n: 2 });
    await kv.delete('a');
    expect(await kv.get('a')).toBeUndefined();
    await KeyValueStore.open(db);
    const v = await db.get<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBe(SCHEMA_VERSION);
    await db.run("INSERT INTO kv (key, value) VALUES ('bad', '{')");
    expect(await kv.get('bad')).toBeUndefined();
  });
});

describe('format memory', () => {
  it('remembers the last format picked per type, ignoring junk', async () => {
    const { kv } = await setup();
    const memory = formatMemory(kv);
    expect(await memory.load()).toEqual({});
    await memory.remember('product', 'upca');
    await memory.remember('text', 'datamatrix');
    await memory.remember('product', 'ean8');
    expect(await memory.load()).toEqual({ product: 'ean8', text: 'datamatrix' });
    await kv.set('editor.lastFormats', { text: 'qr-model1', wifi: 'aztec', nope: 'qr' });
    expect(await memory.load()).toEqual({ wifi: 'aztec' });
    expect(startingFormat('wifi', await memory.load())).toBe('aztec');
  });
});

describe('Editor → CodeStore', () => {
  it('saves a new code, edits it in place, then copies it', async () => {
    const { store, kv } = await setup();
    const memory = formatMemory(kv);
    let s = newEditor('text', { lastFormats: await memory.load() });
    s = setFormat(setField(s, 'text', 'Gym locker 42'), 'code128');
    const created = await save(store, s, 'save');
    expect(created).toMatchObject({
      id: 'id1',
      kind: 'created',
      format: 'code128',
      text: 'Gym locker 42',
      name: null,
      autoName: 'Gym locker 42',
      renderOptions: { barcolor: '000000', backgroundcolor: 'FFFFFF', quietZone: true },
    });
    const remember = formatToRemember(s);
    if (remember) await memory.remember(remember.type, remember.format);
    expect(newEditor('text', { lastFormats: await memory.load() }).format).toBe('code128');

    const edit = setField(editorFromCode(created), 'text', 'Gym locker 43');
    const inPlace = await save(store, edit, 'save');
    expect(inPlace.id).toBe('id1');
    expect(inPlace.text).toBe('Gym locker 43');
    const copy = await save(store, edit, 'save-as-copy');
    expect(copy).toMatchObject({ id: 'id2', copiedFromId: 'id1', kind: 'created' });
  });

  it('saves an edited scanned code only as a copy, leaving the scan as it was', async () => {
    const { store } = await setup();
    const { code: scanned } = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    const e = setField(editorFromCode(scanned), 'password', 'rye-and-spelt');
    expect(saveRequest(e, 'save').ok).toBe(false);
    const copy = await save(store, e, 'save-as-copy');
    expect(copy).toMatchObject({ kind: 'created', copiedFromId: scanned.id, parsedType: 'wifi' });
    expect(copy.text).toBe('WIFI:T:WPA;S:Hollow Oak Guest;P:rye-and-spelt;;');
    expect((await store.getCode(scanned.id))?.text).toBe(WIFI_SCAN.text);
  });

  it('stores the encoded bytes, so scanning the printed code merges into it', async () => {
    const { store } = await setup();
    const s = setPayload(newEditor('gs1'), '(01)09521234543213(3103)000123(10)ABC123');
    const created = await save(store, s, 'save');
    expect(created.contentType).toBe('gs1');
    expect(utf8Decode(created.bytes)).toBe(GS1_128_SCAN.text);
    expect(created.identity).toBe(codeIdentity('gs1-128', created.bytes));
    const { merged, code } = await store.insertScan({ result: GS1_128_SCAN, source: 'camera' });
    expect(merged).toBe(true);
    expect(code.id).toBe(created.id);
  });
});
