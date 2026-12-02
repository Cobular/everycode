import { GS1_128_SCAN, scanResult, UPCA_AS_EAN13_SCAN, WIFI_SCAN } from '@/core/test-fixtures';

import { autoOpenTarget, cardActions } from '../cardActions';
import {
  createDescriber,
  createSession,
  describeResult,
  finishBatch,
  isSelected,
  markSaved,
  outlineNumber,
  receive,
  resultKey,
  type SeenCode,
  selectCode,
  selectKey,
  setBatch,
  settle,
  SETTLE_MS,
} from '../session';

const URL_SCAN = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'https://www.gov.uk/government/organisations/hm-revenue-customs',
  symbologyIdentifier: ']Q1',
});

const VCARD_SCAN = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Lovelace;Ada;;;\r\nFN:Ada Lovelace\r\nTEL;TYPE=CELL:+44 20 7946 0958\r\nEMAIL:ada@example.org\r\nEND:VCARD',
  symbologyIdentifier: ']Q1',
});

const BOOK_SCAN = scanResult({
  format: 'EAN13',
  symbology: 'EANUPC',
  text: '9780306406157',
  symbologyIdentifier: ']E0',
});

const describe1 = (r = WIFI_SCAN) => describeResult(r, new Date('2026-11-30T12:00:00Z'));
const wifi = describe1();
const url = describe1(URL_SCAN);
const book = describe1(BOOK_SCAN);
const gs1 = describe1(GS1_128_SCAN);

describe('describeResult', () => {
  it('names the code and writes `<format> · <type>`', () => {
    expect(wifi.name).toBe('Hollow Oak Guest');
    expect(wifi.secondary).toBe('QR Code · Wi-Fi');
    expect(url.secondary).toBe('QR Code · Link');
    expect(book.name).toBe('ISBN 9780306406157');
    expect(gs1.format).toBe('gs1-128');
    expect(gs1.secondary).toBe('GS1-128 · GS1');
  });

  it('keys codes by format and bytes', () => {
    expect(resultKey(WIFI_SCAN)).toBe(resultKey({ ...WIFI_SCAN, position: GS1_128_SCAN.position }));
    expect(resultKey(WIFI_SCAN)).not.toBe(resultKey(URL_SCAN));
    expect(resultKey(UPCA_AS_EAN13_SCAN)).toBe(
      `EAN13:${Array.from(UPCA_AS_EAN13_SCAN.bytes, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()}`
    );
  });

  it('reuses descriptions but keeps the latest position', () => {
    const d = createDescriber();
    const first = d(WIFI_SCAN);
    const moved = { ...WIFI_SCAN, orientation: 90 };
    const again = d(moved);
    expect(again.name).toBe(first.name);
    expect(again.result).toBe(moved);
  });
});

describe('single mode', () => {
  it('shows and saves one code once while it stays in frame', () => {
    let s = createSession(false);
    let r = receive(s, [wifi], 'camera', 0);
    expect(r.session.card).toMatchObject({ kind: 'single', code: { key: wifi.key } });
    expect(r.fresh).toEqual([wifi]);
    // Saved once it has been on its own for SETTLE_MS (see below).
    expect(r.save).toEqual([]);
    s = r.session;

    r = receive(s, [wifi], 'camera', SETTLE_MS);
    expect(r.fresh).toEqual([]);
    expect(r.save).toEqual([wifi]);
    s = r.session;

    r = receive(s, [wifi], 'camera', 1000);
    expect(r.save).toEqual([]);
    s = r.session;

    // It leaves the frame; the card stays.
    r = receive(s, [], 'camera', 1500);
    expect(r.session.card?.kind).toBe('single');
    expect(r.session.visible).toEqual([]);
    s = r.session;

    // Scanning it again is a rescan: saved again (the store merges it).
    r = receive(s, [wifi], 'camera', 3000);
    expect(receive(r.session, [wifi], 'camera', 3000 + SETTLE_MS).save).toEqual([wifi]);
  });

  it('replaces the card with a new code', () => {
    const s = receive(createSession(false), [wifi], 'camera', 0).session;
    const r = receive(s, [url], 'camera', 100);
    expect(r.session.card).toMatchObject({ kind: 'single', code: { key: url.key } });
    // The camera moved on from the Wi-Fi code, read on its own: it is saved now.
    expect(r.save).toEqual([wifi]);
    expect(settle(r.session, 100 + SETTLE_MS).save).toEqual([url]);
  });

  it('does not save the first of several codes coming into focus one by one', () => {
    // The phone is lifted to a sheet: the link is read 200 ms before the others.
    let s = createSession(false);
    const saved: SeenCode[] = [];
    const frames: [number, SeenCode[]][] = [
      [0, [url]],
      [100, [url]],
      [200, [url, gs1]],
      [300, [url, gs1, book]],
      [900, [url, gs1, book]],
    ];
    for (const [t, codes] of frames) {
      const r = receive(s, codes, 'camera', t);
      saved.push(...r.save);
      s = r.session;
    }
    expect(saved).toEqual([]);
    expect(s.card).toMatchObject({ kind: 'multi' });
    expect(settle(s, Infinity).save).toEqual([]);
  });

  it('saves a code read on its own when it leaves, when time is up, or not twice', () => {
    const s = receive(createSession(false), [url], 'camera', 0).session;
    expect(receive(s, [], 'camera', 150).save).toEqual([url]);
    // No frame comes (the camera stopped): the screen settles it when the time is up.
    expect(settle(s, SETTLE_MS - 1).save).toEqual([]);
    const r = settle(s, SETTLE_MS);
    expect(r.save).toEqual([url]);
    expect(r.session.pending).toBeNull();
    // Saved by hand first (Save, Details, Add label).
    expect(settle(markSaved(s, [url.key]), Infinity).save).toEqual([]);
  });

  it('lists several codes and saves none until asked', () => {
    let s = createSession(false);
    const r = receive(s, [book, gs1, url], 'camera');
    expect(r.save).toEqual([]);
    expect(r.fresh).toHaveLength(3);
    s = r.session;
    expect(s.card).toMatchObject({ kind: 'multi', selected: 0 });
    expect(outlineNumber(s, gs1.key)).toBe(2);
    expect(isSelected(s, book.key)).toBe(true);

    s = selectKey(s, url.key);
    expect(isSelected(s, url.key)).toBe(true);
    s = selectCode(s, 9);
    expect(isSelected(s, url.key)).toBe(true);

    // One code briefly lost: the list stays, selection too.
    const lost = receive(s, [book, url], 'camera');
    expect(lost.session.card).toBe(s.card);
    expect(lost.save).toEqual([]);
    const only = receive(lost.session, [url], 'camera');
    expect(only.session.card).toBe(s.card);

    // A new code replaces the list, keeping the selection where it can.
    const next = receive(only.session, [url, wifi], 'camera');
    expect(next.session.card).toMatchObject({ kind: 'multi', selected: 0 });
    expect(outlineNumber(next.session, wifi.key)).toBe(2);
  });

  it('keeps listed codes in place when a new code joins', () => {
    const listed = receive(createSession(false), [book, gs1, url], 'camera').session;
    // The reader reports codes in no fixed order; the Wi-Fi code is new.
    const next = receive(listed, [wifi, url, book], 'camera').session;
    expect(next.card?.kind).toBe('multi');
    expect([book, url, wifi].map((c) => outlineNumber(next, c.key))).toEqual([1, 2, 3]);
  });

  it('treats every code in a photo as new', () => {
    const s = receive(createSession(false), [wifi], 'camera').session;
    const r = receive(s, [wifi], 'photo');
    expect(r.fresh).toEqual([wifi]);
    expect(r.save).toEqual([wifi]);
    expect(r.session.card).toMatchObject({ source: 'photo' });
    // A photo does not change what the camera sees.
    expect(r.session.visible).toEqual([wifi.key]);
  });
});

describe('batch mode', () => {
  it('saves every new code and counts repeats', () => {
    let s = createSession(true);
    let r = receive(s, [book, gs1], 'camera');
    expect(r.save).toEqual([book, gs1]);
    expect(r.session.card).toBeNull();
    s = receive(r.session, [], 'camera').session;
    r = receive(s, [gs1], 'camera');
    s = receive(r.session, [], 'camera').session;
    r = receive(s, [gs1, url], 'camera');
    expect(r.save).toEqual([gs1, url]);
    expect(r.session.tray.map((e) => [e.code.key, e.count])).toEqual([
      [url.key, 1],
      [gs1.key, 3],
      [book.key, 1],
    ]);
    expect(outlineNumber(r.session, gs1.key)).toBeNull();
    expect(finishBatch(r.session).tray).toEqual([]);
  });

  it('starts empty when switched', () => {
    const single = receive(createSession(false), [wifi], 'camera').session;
    const batch = setBatch(single, true);
    expect(batch).toMatchObject({ batch: true, card: null, tray: [] });
    expect(setBatch(batch, true)).toBe(batch);
  });
});

describe('card actions', () => {
  it('joins Wi-Fi and copies the password', () => {
    expect(cardActions(wifi.parsed, WIFI_SCAN.text)).toEqual([
      { id: 'primary', label: 'Join', kind: 'join-wifi' },
      { id: 'copy', label: 'Copy password', value: 'sourdough-starter' },
      { id: 'details', label: 'Details' },
    ]);
  });

  it('opens links', () => {
    const actions = cardActions(url.parsed, URL_SCAN.text);
    expect(actions[0]).toMatchObject({ label: 'Open', kind: 'open-url', target: URL_SCAN.text });
    expect(actions[1]).toMatchObject({ label: 'Copy link' });
    expect(autoOpenTarget(url.parsed)).toBe(URL_SCAN.text);
    expect(autoOpenTarget(wifi.parsed)).toBeNull();
  });

  it('adds contacts', () => {
    const contact = describe1(VCARD_SCAN);
    expect(contact.name).toBe('Ada Lovelace');
    expect(cardActions(contact.parsed, VCARD_SCAN.text)[0]).toMatchObject({
      label: 'Add',
      kind: 'add-contact',
    });
  });

  it('copies when the type has no action', () => {
    expect(cardActions(gs1.parsed, GS1_128_SCAN.text)).toEqual([
      { id: 'copy', label: 'Copy', value: GS1_128_SCAN.text },
      { id: 'details', label: 'Details' },
    ]);
  });
});
