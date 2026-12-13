import type { ScanResult } from '@/core/scan-result';
import { GS1_128_SCAN, scanResult, WIFI_SCAN } from '@/core/test-fixtures';

import { createDescriber, createSession, receive } from '../session';
import { createCodeTracker, HOLD_MS, type TrackedCode } from '../tracker';

const FRAME = { width: 720, height: 1280 };

const quad = (...xy: number[]): ScanResult['position'] => [
  { x: xy[0]!, y: xy[1]! },
  { x: xy[2]!, y: xy[3]! },
  { x: xy[4]!, y: xy[5]! },
  { x: xy[6]!, y: xy[7]! },
];

// A hand-held sheet as Everycode's native reader (zxing-cpp 3.2) saw it in a 720×1280 frame:
// each code's position is the reader's own, and the reader reports them in a different order
// from frame to frame.
const WIFI = { ...WIFI_SCAN, position: quad(104, 240, 266, 216, 291, 379, 127, 402) };
const URL = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'https://www.gov.uk/government/organisations/hm-revenue-customs',
  symbologyIdentifier: ']Q1',
  position: quad(444, 230, 609, 242, 598, 406, 434, 395),
});
const GS1 = { ...GS1_128_SCAN, position: quad(153, 596, 266, 619, 242, 732, 130, 708) };
const ISBN = scanResult({
  format: 'EAN13',
  symbology: 'EANUPC',
  text: '9780306406157',
  symbologyIdentifier: ']E0',
  position: quad(375, 622, 623, 622, 629, 724, 380, 724),
});
const BOARDING_PASS = scanResult({
  format: 'Aztec',
  symbology: 'Aztec',
  text: 'M1DOE/JANE            EABC123 SFOJFKUA 0837 123Y014C0042 100',
  symbologyIdentifier: ']z0',
  position: quad(286, 911, 436, 915, 431, 1065, 281, 1061),
});
const SHEET = [URL, WIFI, GS1, ISBN, BOARDING_PASS];

/** The same reading, moved by (dx, dy). */
const moved = (r: ScanResult, dx: number, dy: number): ScanResult => ({
  ...r,
  position: quad(...r.position.flatMap((p) => [p.x + dx, p.y + dy])),
});

function track() {
  const reports: TrackedCode[][] = [];
  const tracker = createCodeTracker((codes) => reports.push(codes));
  /** Reads a frame `after` ms after the previous one. */
  const read = (after: number, results: ScanResult[]) => {
    jest.advanceTimersByTime(after);
    tracker.push(results, FRAME);
    return reports.at(-1)!;
  };
  return { tracker, reports, read };
}

const texts = (codes: TrackedCode[]) => codes.map((c) => c.result.text);

describe('createCodeTracker', () => {
  beforeEach(() => jest.useFakeTimers({ now: 0 }));
  afterEach(() => jest.useRealTimers());

  it('holds codes the reader misses for a frame while it reads the others', () => {
    const { read } = track();
    const first = read(0, SHEET);
    for (let i = 0; i < 5; i++) read(100, SHEET);
    // The reader drops the Wi-Fi code and the ISBN for a frame, then reads all five again.
    const missed = read(100, [URL, GS1, BOARDING_PASS]);
    expect(missed.map((c) => c.id)).toEqual(first.map((c) => c.id));
    expect(missed.find((c) => c.result === ISBN)?.corners).toEqual(ISBN.position);
    const again = read(100, [GS1, URL, BOARDING_PASS, ISBN, WIFI]);
    expect(again.map((c) => c.id)).toEqual(first.map((c) => c.id));
  });

  it('lets a code go once it has not been read for a while', () => {
    const { read, reports } = track();
    read(0, [WIFI, URL]);
    for (let t = 100; t < HOLD_MS; t += 100) {
      expect(texts(read(100, [URL]))).toEqual([WIFI.text, URL.text]);
    }
    expect(texts(read(100, [URL]))).toEqual([URL.text]);
    // Nothing more is read: once the hold is over, [] says the last code has left.
    jest.advanceTimersByTime(HOLD_MS - 1);
    expect(reports.at(-1)).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(reports.at(-1)).toEqual([]);
    const count = reports.length;
    jest.advanceTimersByTime(5000);
    expect(reports).toHaveLength(count);
  });

  it('lets go of a code at once when the camera has moved on to other codes', () => {
    const { read } = track();
    read(0, [WIFI]);
    // Scanning one code after another: the next one is read 200 ms later.
    expect(texts(read(200, [moved(ISBN, 0, -400)]))).toEqual([ISBN.text]);
  });

  it('holds codes longer on a slow device', () => {
    const { read } = track();
    const first = read(0, [URL, WIFI]);
    for (let i = 0; i < 4; i++) read(300, [URL, WIFI]);
    // Reading a frame takes 300 ms here: a frame without the Wi-Fi code leaves 600 ms
    // between two readings of it.
    read(300, [URL]);
    expect(read(300, [WIFI, URL]).map((c) => c.id)).toEqual(first.map((c) => c.id));
  });

  it('tells two copies of one code apart, in whichever order they are read', () => {
    const { read } = track();
    const left = WIFI;
    const right = moved(WIFI, 340, 10);
    const [a, b] = read(0, [left, right]);
    expect(a!.id).not.toBe(b!.id);
    expect(a!.key).toBe(b!.key);
    const next = read(100, [moved(right, 3, 2), moved(left, -2, 1)]);
    expect(next.map((c) => [c.id, Math.round(c.corners[0].x)])).toEqual([
      [a!.id, 102],
      [b!.id, 447],
    ]);
  });

  it('lists codes in reading order, and keeps them in place as others come and go', () => {
    const { read } = track();
    const first = read(0, [BOARDING_PASS, ISBN, URL, WIFI, GS1]);
    expect(first.map((c) => c.result)).toEqual([WIFI, URL, GS1, ISBN, BOARDING_PASS]);
    const book = scanResult({
      format: 'EAN13',
      symbology: 'EANUPC',
      text: '9780141036144',
      symbologyIdentifier: ']E0',
      position: quad(60, 40, 300, 40, 305, 150, 64, 150),
    });
    expect(texts(read(100, [book, ...SHEET]))).toEqual([...texts(first), book.text]);
  });

  it('keeps a book’s add-on once read, though most frames miss it', () => {
    // A paperback (ISBN 978-0-06-293606-6, price 53200): its blurred add-on reads now and then.
    const bare = scanResult({
      format: 'EAN13',
      symbology: 'EANUPC',
      text: '9780062936066',
      symbologyIdentifier: ']E0',
      lineCount: 89,
      position: quad(160, 700, 560, 700, 560, 860, 160, 860),
    });
    const withAddOn = scanResult({
      format: 'EAN13',
      symbology: 'EANUPC',
      text: '9780062936066 53200',
      bytes: new TextEncoder().encode('978006293606653200'),
      symbologyIdentifier: ']E3',
      extra: { EanAddOn: '53200' },
      lineCount: 2,
      position: quad(160, 700, 800, 700, 800, 860, 160, 860),
    });
    const { read } = track();
    const first = read(0, [bare])[0]!;
    const upgraded = read(33, [withAddOn]);
    expect(upgraded).toHaveLength(1);
    expect(upgraded[0]!.id).toBe(first.id);
    expect(upgraded[0]!.result.text).toBe('9780062936066 53200');
    // Later frames that miss the add-on move the outline but keep it.
    const later = read(33, [moved(bare, 10, 0)]);
    expect(later).toHaveLength(1);
    expect(later[0]!.result.text).toBe('9780062936066 53200');
    expect(later[0]!.corners[0]).toEqual({ x: 170, y: 700 });
  });

  it('starts over when the frame turns', () => {
    const { tracker, reports } = track();
    tracker.push([WIFI], FRAME);
    tracker.push([WIFI], { width: 1280, height: 720 });
    expect(reports[1]![0]!.id).not.toBe(reports[0]![0]!.id);
  });

  it('cancel drops a pending report', () => {
    const { tracker, reports } = track();
    tracker.push([WIFI], FRAME);
    tracker.cancel();
    jest.advanceTimersByTime(5000);
    expect(reports).toHaveLength(1);
  });
});

describe('the scan session behind the tracker', () => {
  beforeEach(() => jest.useFakeTimers({ now: 0 }));
  afterEach(() => jest.useRealTimers());

  it('ticks, saves and counts each code once while the reader keeps missing some', () => {
    const describeCode = createDescriber();
    let session = createSession(true);
    const ticks: string[][] = [];
    const saved: string[] = [];
    const tracker = createCodeTracker((codes) => {
      const r = receive(
        session,
        codes.map((c) => describeCode(c.result)),
        'camera'
      );
      session = r.session;
      if (r.fresh.length) ticks.push(r.fresh.map((c) => c.result.text));
      saved.push(...r.save.map((c) => c.result.text));
    });
    // Nine seconds of the sheet held still, with the misses the reader made in them.
    const misses: Record<number, ScanResult[]> = {
      6: [WIFI, ISBN],
      20: [ISBN, BOARDING_PASS],
      39: [WIFI, ISBN],
      40: [ISBN],
      48: [ISBN],
      61: [ISBN],
      65: [ISBN],
      69: [ISBN],
      82: [WIFI, ISBN],
    };
    for (let frame = 0; frame < 90; frame++) {
      tracker.push(
        SHEET.filter((r) => !misses[frame]?.includes(r)),
        FRAME
      );
      jest.advanceTimersByTime(100);
    }
    const all = SHEET.map((r) => r.text).sort();
    expect(ticks).toHaveLength(1);
    expect([...ticks[0]!].sort()).toEqual(all);
    expect([...saved].sort()).toEqual(all);
    expect(session.tray.map((e) => e.count)).toEqual([1, 1, 1, 1, 1]);
  });
});
