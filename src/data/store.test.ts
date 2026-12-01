/**
 * @jest-environment node
 */
import { codeIdentity, utf8Encode } from '../core';
import { BINARY_SCAN, GS1_128_SCAN, UPCA_AS_EAN13_SCAN, WIFI_SCAN } from '../core/test-fixtures';
import type { SqlDriver } from './driver';
import { nodeSqliteDriver } from './node-sqlite-driver';
import { migrate, SCHEMA_VERSION } from './schema';
import { CodeStore } from './store';

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 30, 12, 0).getTime();
let seq = 0;

async function setup() {
  const db = nodeSqliteDriver();
  let clock = T0;
  const store = await CodeStore.open(db, { now: () => clock, newId: () => `id${++seq}` });
  return { db, store, tick: (ms: number) => (clock += ms) };
}

describe('schema', () => {
  it('migrates once and refuses a newer database', async () => {
    const db: SqlDriver = nodeSqliteDriver();
    expect(await migrate(db)).toEqual([1]);
    expect(await migrate(db)).toEqual([]);
    expect((await db.get<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(
      SCHEMA_VERSION
    );
    await db.exec('PRAGMA user_version = 99');
    await expect(migrate(db)).rejects.toThrow('newer version');
    await db.close();
  });

  it('rolls back a failed transaction', async () => {
    const { db, store } = await setup();
    const { code } = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    await expect(
      db.transaction(async () => {
        await store.setNotes(code.id, 'lost');
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    expect((await store.getCode(code.id))?.notes).toBe('');
  });
});

describe('CodeStore', () => {
  it('saves scans and merges repeats into the scan history', async () => {
    const { store, tick } = await setup();
    const first = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    expect(first.merged).toBe(false);
    tick(60_000);
    const again = await store.insertScan({ result: WIFI_SCAN, source: 'photo' });
    expect(again).toMatchObject({ merged: true, code: { id: first.code.id, scanCount: 2 } });
    const stored = await store.getCode(first.code.id);
    expect(stored).toEqual(again.code);
    expect(Array.from(stored!.bytes)).toEqual(Array.from(utf8Encode(WIFI_SCAN.text)));
    expect((await store.getScans(first.code.id)).map((s) => s.source)).toEqual(['photo', 'camera']);
    expect((await store.getScans(first.code.id))[0].quad?.[1]).toEqual({ x: 129, y: 30 });
    const separate = await store.insertScan(
      { result: WIFI_SCAN, source: 'camera' },
      { merge: false }
    );
    expect(separate.merged).toBe(false);
    expect((await store.listCodes()).codes).toHaveLength(2);
  });

  it('merges a scan into the created code it came from', async () => {
    const { store } = await setup();
    const created = await store.saveCreated({ format: 'upca', text: '03600029145' });
    const scan = await store.insertScan({ result: UPCA_AS_EAN13_SCAN, source: 'camera' });
    expect(scan).toMatchObject({
      merged: true,
      code: { id: created.id, kind: 'created', scanCount: 1 },
    });
    expect(
      await store.findByIdentity(codeIdentity('upca', utf8Encode('036000291452')))
    ).toMatchObject({
      id: created.id,
    });
  });

  it('lists with search, filters, sorts and date groups', async () => {
    const { store, tick } = await setup();
    const wifi = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    tick(-DAY);
    await store.insertScan({ result: GS1_128_SCAN, source: 'camera' });
    tick(-10 * DAY);
    const link = await store.saveCreated({
      format: 'qr',
      text: 'https://example.com/menu',
      notes: '50%_off',
    });
    tick(11 * DAY + 1000);
    const bin = (await store.insertScan({ result: BINARY_SCAN, source: 'paste' })).code.autoName;
    await store.setStarred(wifi.code.id, true);

    const all = await store.listCodes({ now: new Date(T0) });
    expect(all.codes.map((c) => c.autoName)).toEqual([
      bin,
      'Hollow Oak Guest',
      '09521234543213',
      'example.com/menu',
    ]);
    expect(all.groups.map((g) => [g.title, g.items.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      ['November', 1],
    ]);
    const names = async (opts: Parameters<CodeStore['listCodes']>[0]) =>
      (await store.listCodes(opts)).codes.map((c) => c.autoName);
    expect(await names({ filter: 'starred' })).toEqual(['Hollow Oak Guest']);
    expect(await names({ filter: 'created' })).toEqual(['example.com/menu']);
    expect(await names({ filter: 'scanned', limit: 1 })).toHaveLength(1);
    expect(await names({ filter: 'products' })).toEqual(['09521234543213']);
    expect(await names({ filter: 'wifi' })).toEqual(['Hollow Oak Guest']);
    expect(await names({ filter: { id: 'links', label: 'Links', types: ['url'] } })).toEqual([
      'example.com/menu',
    ]);
    expect(await names({ search: 'sourdough' })).toEqual(['Hollow Oak Guest']);
    expect(await names({ search: '50%_' })).toEqual(['example.com/menu']);
    expect(await names({ search: '%' })).toEqual(['example.com/menu']);
    expect(await names({ sort: 'oldest' })).toEqual([
      'example.com/menu',
      '09521234543213',
      'Hollow Oak Guest',
      bin,
    ]);
    const byName = await store.listCodes({ sort: 'name' });
    expect(byName.groups).toHaveLength(1);
    expect(byName.codes[0].autoName).toBe('09521234543213');
    expect((await store.listCodes({ sort: 'most-scanned', search: 'nothing' })).groups).toEqual([]);
    expect(await store.counts()).toEqual({
      all: 4,
      scanned: 3,
      created: 1,
      starred: 1,
      wifi: 1,
      links: 1,
      products: 1,
    });
    expect(link.parsedType).toBe('url');
  });

  it('renames, notes, stars and deletes', async () => {
    const { store, tick } = await setup();
    const { code } = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    tick(1000);
    await store.rename(code.id, '  Guest network ');
    await store.setNotes(code.id, 'Router in the attic');
    await store.setStarred(code.id, true);
    expect(await store.getCode(code.id)).toMatchObject({
      name: 'Guest network',
      notes: 'Router in the attic',
      starred: true,
      updatedAt: T0 + 1000,
      lastUsedAt: T0,
    });
    await store.rename(code.id, '');
    expect((await store.getCode(code.id))?.name).toBeNull();
    await store.deleteCode(code.id);
    expect(await store.getCode(code.id)).toBeUndefined();
    expect(await store.getScans(code.id)).toEqual([]);
    await store.insertScan({ result: GS1_128_SCAN, source: 'camera' });
    await store.deleteAll();
    expect((await store.counts()).all).toBe(0);
  });

  it('edits created codes in place, and copies scanned ones', async () => {
    const { store, tick } = await setup();
    const created = await store.saveCreated({ format: 'qr', text: 'https://a.example' });
    tick(1000);
    const edited = await store.saveCreated({
      id: created.id,
      format: 'qr',
      text: 'https://b.example',
    });
    expect(edited).toMatchObject({ id: created.id, autoName: 'b.example', updatedAt: T0 + 1000 });
    expect((await store.getCode(created.id))?.text).toBe('https://b.example');
    const { code: scanned } = await store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    await expect(store.saveCreated({ id: scanned.id, format: 'qr', text: 'x' })).rejects.toThrow(
      'cannot be edited'
    );
    await expect(store.saveCreated({ id: 'missing', format: 'qr', text: 'x' })).rejects.toThrow(
      'not found'
    );
    await store.setNotes(scanned.id, 'keep');
    const copy = await store.saveAsCopy(scanned.id, {
      format: 'qr',
      text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:new-password;;',
      renderOptions: { eclevel: 'H' },
    });
    expect(copy).toMatchObject({
      kind: 'created',
      copiedFromId: scanned.id,
      notes: 'keep',
      renderOptions: { eclevel: 'H' },
    });
    expect((await store.getCode(scanned.id))?.text).toBe(WIFI_SCAN.text);
    await expect(store.saveAsCopy('missing', { format: 'qr', text: 'x' })).rejects.toThrow(
      'not found'
    );
    await store.deleteCode(scanned.id);
    expect((await store.getCode(copy.id))?.copiedFromId).toBeNull();
  });

  it('exports and imports JSON backups', async () => {
    const a = await setup();
    const { code } = await a.store.insertScan({ result: WIFI_SCAN, source: 'camera' });
    a.tick(1000);
    await a.store.insertScan({ result: WIFI_SCAN, source: 'photo' });
    const copy = await a.store.saveAsCopy(code.id, { format: 'qr', text: 'hello' });
    await a.store.insertScan({ result: BINARY_SCAN, source: 'paste' });
    const backup = await a.store.exportBackup();
    expect(backup.codes).toHaveLength(3);
    expect(backup.scans).toHaveLength(3);
    const selected = await a.store.exportBackup(undefined, [code.id]);
    expect(selected.codes.map((c) => c.id)).toEqual([code.id]);
    expect(selected.scans.map((s) => s.source)).toEqual(['camera', 'photo']);
    expect((await a.store.exportBackup(undefined, [])).codes).toHaveLength(0);

    const b = await setup();
    expect(await b.store.importBackup(JSON.stringify(backup))).toEqual({
      codesAdded: 3,
      codesUpdated: 0,
      scansAdded: 3,
    });
    expect(await b.store.getCode(code.id)).toMatchObject({ scanCount: 2, copiedFromId: null });
    expect((await b.store.getCode(copy.id))?.copiedFromId).toBe(code.id);
    const bin = (await b.store.listCodes({ search: 'hello' })).codes.find(
      (c) => c.contentType === 'binary'
    );
    expect(Array.from(bin!.bytes)).toEqual(Array.from(BINARY_SCAN.bytes));
    expect(await b.store.importBackup(backup)).toEqual({
      codesAdded: 0,
      codesUpdated: 0,
      scansAdded: 0,
    });

    await a.store.rename(code.id, 'Renamed later');
    const newer = await a.store.exportBackup();
    expect(await b.store.importBackup(newer, 'merge')).toMatchObject({ codesUpdated: 1 });
    expect((await b.store.getCode(code.id))?.name).toBe('Renamed later');

    await b.store.insertScan({ result: GS1_128_SCAN, source: 'camera' });
    expect(await b.store.importBackup(backup, 'replace')).toMatchObject({ codesAdded: 3 });
    expect((await b.store.counts()).all).toBe(3);
    await expect(b.store.importBackup('{"app":"other"}')).rejects.toThrow(
      'Not an Everycode backup'
    );
  });
});
