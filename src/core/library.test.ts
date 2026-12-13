import { BackupError, backupFileName, parseBackup, serializeBackup, toBackup } from './backup';
import { utf8Encode } from './bytes';
import {
  buildCreatedCode,
  codeIdentity,
  createdCodeFields,
  identityBytes,
  identityForScan,
  newId,
  planScan,
  updateCreatedCode,
} from './identity';
import {
  codeSecondaryLine,
  dateGroup,
  groupByDate,
  libraryFilter,
  LIBRARY_FILTERS,
  matchesFilter,
  matchesSearch,
  sortCodes,
} from './library';
import { displayName, eciFromBytes, parseCode, type Code } from './model';
import { autoName, truncateName } from './naming';
import { parseContent } from './parsers';
import {
  BINARY_SCAN,
  ECI_SCAN,
  GS1_128_SCAN,
  UPCA_AS_EAN13_SCAN,
  WIFI_SCAN,
  scanResult,
} from './test-fixtures';

const NOW = new Date('2026-11-30T12:00:00Z');
let n = 0;
const ids = () => `id-${++n}`;
const name = (text: string, format?: string) =>
  autoName(parseContent({ text, format, now: NOW }), text, format);

describe('autoName', () => {
  it('names each content type per DESIGN.md', () => {
    expect(name(WIFI_SCAN.text)).toBe('Hollow Oak Guest');
    expect(name('BEGIN:VCARD\nVERSION:3.0\nN:Doe;Jane;;;\nEND:VCARD')).toBe('Jane Doe');
    expect(name('MECARD:ORG:Acme Ltd;TEL:+1555;;')).toBe('Acme Ltd');
    expect(name('BEGIN:VEVENT\nSUMMARY:Sourdough workshop\nEND:VEVENT')).toBe('Sourdough workshop');
    expect(name('M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100')).toBe(
      'YUL → FRA · 1A'
    );
    expect(name('https://www.example.com/menu/today/?table=4')).toBe('example.com/menu/today');
    expect(name('(01)09521234543213(10)ABC123')).toBe('09521234543213');
    expect(name('5901234123457', 'ean13')).toBe('5901234123457');
    expect(name('(00)095287654321012346')).toBe('095287654321012346');
    expect(name('9780306406157', 'isbn')).toBe('ISBN 9780306406157');
    expect(name('ISSN 0317-8471')).toBe('ISSN 0317-8471');
    expect(name('9790260532113', 'ismn')).toBe('ISMN 9790260532113');
    expect(name('geo:37.786971,-122.399677?q=Moscone%20Center')).toBe('Moscone Center');
    expect(name('geo:37.786971,-122.399677')).toBe('37.786971, -122.399677');
    expect(name('tel:+15555550123')).toBe('+15555550123');
    expect(name('SMSTO:+15555550123:hi')).toBe('+15555550123');
    expect(name('mailto:jane@example.com')).toBe('jane@example.com');
    expect(name('otpauth://totp/Example:alice@google.com?secret=JBSWY3DPEHPK3PXP')).toBe(
      'Example (alice@google.com)'
    );
    expect(name('otpauth://totp/Solo?secret=JBSWY3DPEHPK3PXP')).toBe('Solo');
    expect(name('BCD\n001\n1\nSCT\nBPOTBEB1\nRed Cross of Belgium\nBE72000000001616\nEUR1')).toBe(
      'Red Cross of Belgium'
    );
    expect(name('Just a note\nsecond line')).toBe('Just a note');
  });

  it('names untitled structured codes by their type, never their markup', () => {
    expect(name('BEGIN:VEVENT\nDTSTART:20261213T193000\nEND:VEVENT')).toMatch(/2026/);
    expect(name('BEGIN:VEVENT\nEND:VEVENT')).toBe('Event');
    expect(name('BEGIN:VCARD\nVERSION:3.0\nEND:VCARD')).not.toMatch(/BEGIN/);
  });

  it('truncates long text at a word, and falls back to the format', () => {
    expect(truncateName('The quick brown fox jumps over the lazy dog near the riverbank')).toBe(
      'The quick brown fox jumps over the lazy…'
    );
    expect(truncateName('x'.repeat(50))).toBe(`${'x'.repeat(40)}…`);
    expect(truncateName('\n\n  tabs\tand\u0000controls ')).toBe('tabs and controls');
    expect(autoName(parseContent({ text: '' }), '', 'qr')).toBe('QR Code');
    expect(autoName(parseContent({ text: '' }), '', 'code128')).toBe('Code 128');
    expect(autoName(parseContent({ text: '' }), '', 'maxicode')).toBe('MaxiCode');
    expect(autoName(parseContent({ text: '' }), '', 'datamatrix')).toBe('Data Matrix code');
    expect(autoName(parseContent({ text: '' }), '')).toBe('Untitled code');
  });
});

describe('identity and merging', () => {
  it('keys on format and bytes, normalising UPC payloads', () => {
    expect(codeIdentity('qr', utf8Encode('a'))).toMatch(/^qr:[0-9a-f]{64}$/);
    expect(codeIdentity('qr', utf8Encode('a'))).not.toBe(codeIdentity('aztec', utf8Encode('a')));
    expect(codeIdentity('upca', utf8Encode('036000291452'))).toBe(
      codeIdentity('upca', utf8Encode('0036000291452'))
    );
    expect(codeIdentity('upce', utf8Encode('01234565'))).toBe(
      codeIdentity('upce', utf8Encode('0012345000065'))
    );
    expect(identityBytes('hibc-code39', utf8Encode('a999BJC5D6E71.'))).toEqual(
      utf8Encode('+A999BJC5D6E71.')
    );
    expect(identityForScan(UPCA_AS_EAN13_SCAN)).toBe(
      codeIdentity('upca', utf8Encode('036000291452'))
    );
  });

  it('inserts a first scan and merges a rescan', () => {
    const first = planScan({ result: WIFI_SCAN, source: 'camera', at: 1000 }, undefined, {
      newId: ids,
    });
    expect(first.action).toBe('insert');
    expect(first.code).toMatchObject({
      kind: 'scanned',
      format: 'qr',
      parsedType: 'wifi',
      autoName: 'Hollow Oak Guest',
      contentType: 'text',
      scanCount: 1,
      lastScannedAt: 1000,
      symbol: {
        zxingFormat: 'QRCode',
        version: '4',
        ecLevel: 'M',
        mask: 5,
        symbologyIdentifier: ']Q1',
      },
    });
    expect(first.scan).toMatchObject({ codeId: first.code.id, source: 'camera', at: 1000 });
    expect(first.scan.quad?.[2]).toEqual({ x: 129, y: 129 });

    const again = planScan({ result: WIFI_SCAN, source: 'photo', at: 5000 }, first.code, {
      newId: ids,
    });
    expect(again.action).toBe('merge');
    expect(again.code).toMatchObject({
      id: first.code.id,
      scanCount: 2,
      lastScannedAt: 5000,
      lastUsedAt: 5000,
    });
    expect(again.scan).toMatchObject({ codeId: first.code.id, source: 'photo' });

    const separate = planScan({ result: WIFI_SCAN, source: 'camera' }, first.code, {
      newId: ids,
      merge: false,
    });
    expect(separate.action).toBe('insert');
    expect(() =>
      planScan({ result: GS1_128_SCAN, source: 'camera' }, first.code, { newId: ids })
    ).toThrow('different identity');
  });

  it('stores GS1, binary and ECI scans faithfully', () => {
    const gs1 = planScan({ result: GS1_128_SCAN, source: 'camera', at: 1 }, undefined, {
      newId: ids,
    }).code;
    expect(gs1).toMatchObject({
      format: 'gs1-128',
      contentType: 'gs1',
      parsedType: 'gs1',
      autoName: '09521234543213',
    });
    const bin = planScan({ result: BINARY_SCAN, source: 'paste', at: 1 }, undefined, {
      newId: ids,
    }).code;
    expect(bin).toMatchObject({ contentType: 'binary', parsedType: 'text' });
    expect(Array.from(bin.bytes.slice(0, 4))).toEqual([0xff, 0xfe, 0x00, 0x01]);
    const eci = planScan({ result: ECI_SCAN, source: 'share', at: 1 }, undefined, {
      newId: ids,
    }).code;
    expect(eci.eci).toBe(26);
    expect(eciFromBytes(utf8Encode('no eci \\\\000026'))).toBeNull();
    const unknown = planScan(
      { result: scanResult({ format: 'OtherBarcode', text: 'x' }), source: 'camera', at: 1 },
      undefined,
      { newId: ids }
    ).code;
    expect(unknown.format).toBe('zxing:OtherBarcode');
  });

  it('builds created codes whose bytes match what a scan of them reads', () => {
    const created = buildCreatedCode({ format: 'upca', text: '03600029145' }, { id: 'c1', at: 10 });
    expect(created).toMatchObject({
      kind: 'created',
      scanCount: 0,
      lastScannedAt: null,
      name: null,
    });
    expect(created.identity).toBe(identityForScan(UPCA_AS_EAN13_SCAN));
    const gs1 = createdCodeFields(
      { format: 'gs1-128', text: '(01)09521234543213(3103)000123(10)ABC123' },
      NOW
    );
    expect(gs1).toMatchObject({
      contentType: 'gs1',
      parsedType: 'gs1',
      identity: identityForScan(GS1_128_SCAN),
    });
    const raw = createdCodeFields(
      { format: 'qr', text: '', bytes: Uint8Array.from([0xff, 0x00]) },
      NOW
    );
    expect(raw.contentType).toBe('binary');
    expect(createdCodeFields({ format: 'nope', text: 'x' }, NOW).bytes).toEqual(utf8Encode('x'));
  });

  it('updates created codes in place and refuses scanned ones', () => {
    const code = buildCreatedCode(
      { format: 'qr', text: 'https://a.example', name: '  Menu ', notes: 'n' },
      { id: 'c', at: 10 }
    );
    expect(code.name).toBe('Menu');
    const same = updateCreatedCode(code, { format: 'qr', text: 'https://a.example', name: '' }, 20);
    expect(same).toMatchObject({ name: null, lastUsedAt: 10, updatedAt: 20, notes: 'n' });
    const changed = updateCreatedCode(code, { format: 'qr', text: 'https://b.example' }, 30);
    expect(changed).toMatchObject({ name: 'Menu', lastUsedAt: 30, autoName: 'b.example' });
    const scanned = planScan({ result: WIFI_SCAN, source: 'camera' }, undefined, {
      newId: ids,
    }).code;
    expect(() => updateCreatedCode(scanned, { format: 'qr', text: 'x' }, 1)).toThrow(
      'cannot be edited'
    );
  });

  it('makes v4 ids', () => {
    expect(newId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
    expect(newId()).not.toBe(newId());
  });
});

describe('library presentation', () => {
  const make = (over: Partial<Code>): Code => ({
    ...buildCreatedCode({ format: 'qr', text: 'x' }, { id: ids(), at: NOW.getTime() }),
    ...over,
  });

  it('groups by Today, Yesterday, This week, then month', () => {
    const now = new Date(2026, 10, 30, 15, 0);
    const at = (d: number, m = 10, y = 2026) => new Date(y, m, d, 9, 0).getTime();
    expect(dateGroup(at(30), now)).toBe('Today');
    expect(dateGroup(at(30) + 86_400_000 * 2, now)).toBe('Today');
    expect(dateGroup(at(29), now)).toBe('Yesterday');
    expect(dateGroup(at(24), now)).toBe('This week');
    expect(dateGroup(at(23), now)).toBe('November');
    expect(dateGroup(at(5, 9), now)).toBe('October');
    expect(dateGroup(at(5, 11, 2025), now)).toBe('December 2025');
    const groups = groupByDate([at(30), at(30), at(29), at(2), at(1, 9)], (t) => t, now);
    expect(groups.map((g) => [g.title, g.items.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      ['November', 1],
      ['October', 1],
    ]);
  });

  it('filters, searches and sorts', () => {
    const wifi = make({
      parsedType: 'wifi',
      kind: 'scanned',
      starred: true,
      lastUsedAt: 3,
      scanCount: 4,
      autoName: 'Oak',
    });
    const link = make({
      parsedType: 'url',
      notes: 'Lunch menu',
      lastUsedAt: 2,
      autoName: 'example.com',
    });
    const book = make({
      parsedType: 'isbn',
      name: 'Cookbook',
      lastUsedAt: 1,
      autoName: 'ISBN 978',
    });
    const all = [book, link, wifi];
    const pick = (id: Parameters<typeof libraryFilter>[0]) =>
      all.filter((c) => matchesFilter(c, libraryFilter(id))).map(displayName);
    expect(LIBRARY_FILTERS.map((f) => f.label)).toEqual([
      'All',
      'Scanned',
      'Created',
      'Starred',
      'Wi-Fi',
      'Links',
      'Products',
    ]);
    expect(pick('scanned')).toEqual(['Oak']);
    expect(pick('created')).toEqual(['Cookbook', 'example.com']);
    expect(pick('starred')).toEqual(['Oak']);
    expect(pick('links')).toEqual(['example.com']);
    expect(pick('products')).toEqual(['Cookbook']);
    expect(all.filter((c) => matchesSearch(c, 'LUNCH')).map(displayName)).toEqual(['example.com']);
    expect(all.filter((c) => matchesSearch(c, ' ')).length).toBe(3);
    expect(sortCodes(all, 'recent').map(displayName)).toEqual(['Oak', 'example.com', 'Cookbook']);
    expect(sortCodes(all, 'oldest').map(displayName)).toEqual(['Cookbook', 'example.com', 'Oak']);
    expect(sortCodes(all, 'name').map(displayName)).toEqual(['Cookbook', 'example.com', 'Oak']);
    expect(sortCodes(all, 'most-scanned').map(displayName)[0]).toBe('Oak');
  });

  it('writes the secondary line', () => {
    const line = (
      format: string,
      parsedType: Code['parsedType'],
      kind: Code['kind'],
      text: string
    ) => codeSecondaryLine({ format, parsedType, kind, text });
    expect(line('qr', 'wifi', 'scanned', WIFI_SCAN.text)).toBe('QR Code · Wi-Fi');
    expect(line('code128', 'text', 'created', 'GYM-0042-7781')).toBe('Code 128 · Text · created');
    expect(line('ean13', 'gs1', 'scanned', '4006381333931')).toBe('EAN-13');
    expect(line('gs1-128', 'gs1', 'scanned', '(01)09521234543213(17)261231(10)ABC123')).toBe(
      'GS1-128 · GS1'
    );
    expect(displayName({ name: '  ', autoName: 'Auto' })).toBe('Auto');
    const parsed = parseCode(make({ text: WIFI_SCAN.text }));
    expect(parsed.type).toBe('wifi');
  });
});

describe('backup', () => {
  const scanned = planScan(
    { result: BINARY_SCAN, source: 'camera', at: Date.UTC(2026, 10, 1) },
    undefined,
    { newId: ids }
  );
  const created = buildCreatedCode(
    {
      format: 'qr',
      text: WIFI_SCAN.text,
      renderOptions: { eclevel: 'H', quietZone: true },
      name: 'Guest',
    },
    { id: 'created-1', at: Date.UTC(2026, 10, 2), copiedFromId: scanned.code.id }
  );

  it('round-trips codes and scans, bytes included', () => {
    const backup = toBackup([scanned.code, created], [scanned.scan], NOW);
    expect(backup).toMatchObject({
      app: 'everycode',
      version: 1,
      exportedAt: '2026-11-30T12:00:00.000Z',
    });
    expect(backup.codes[0].bytes).toBe('//4AAWhlbGxvyA==');
    const back = parseBackup(serializeBackup(backup));
    expect(back.codes).toEqual([scanned.code, created]);
    expect(back.scans).toEqual([scanned.scan]);
    expect(backupFileName(NOW)).toBe('everycode-2026-11-30.json');
  });

  it('rejects files that are not valid backups', () => {
    const good = toBackup([scanned.code], [scanned.scan], NOW);
    const bad = (mutate: (b: Record<string, unknown>) => void) => {
      const b = JSON.parse(JSON.stringify(good));
      mutate(b);
      return () => parseBackup(b);
    };
    expect(() => parseBackup('{nope')).toThrow('Not a JSON file');
    expect(() => parseBackup('[]')).toThrow('Not an Everycode backup');
    expect(bad((b) => (b.version = 2))).toThrow('newer version');
    expect(bad((b) => (b.version = 0))).toThrow('Unknown backup version');
    expect(bad((b) => delete b.scans)).toThrow('incomplete');
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].kind = 'stolen'))).toThrow(
      'kind is invalid'
    );
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].bytes = '%%%'))).toThrow(
      'not Base64'
    );
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].parsedType = 'x'))).toThrow(
      'type is invalid'
    );
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].contentType = 'x'))).toThrow(
      'content type'
    );
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].createdAt = 'soon'))).toThrow(
      'not a date'
    );
    expect(bad((b) => ((b.codes as Record<string, unknown>[])[0].id = 7))).toThrow('id is missing');
    expect(bad((b) => ((b.scans as Record<string, unknown>[])[0].source = 'fax'))).toThrow(
      'source is invalid'
    );
    expect(bad((b) => ((b.scans as unknown[])[0] = 'x'))).toThrow('Scan 1 is invalid');
    expect(bad((b) => ((b.codes as unknown[])[0] = null))).toThrow('Code 1 is invalid');
    expect(bad((b) => ((b.scans as Record<string, unknown>[])[0].codeId = 'gone'))).toThrow(
      'missing code'
    );
    expect(() => parseBackup('{}')).toThrow(BackupError);
  });
});
