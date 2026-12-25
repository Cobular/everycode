import {
  activeStop,
  detentTick,
  fromOctaves,
  MAX_ZOOM,
  rampDuration,
  scaleTicks,
  spokenZoom,
  stepZoom,
  toOctaves,
  toTenths,
  usableRange,
  zoomLabel,
  zoomStops,
} from '../zoom';

/** Buttons for a camera, from its raw range and lens factors in lens units. */
const buttons = (min: number, max: number, lenses: number[] | null) =>
  zoomStops(usableRange({ min, max }), lenses);

describe('zoom buttons', () => {
  it.each([
    ['ultra-wide, main and 3× telephoto', 0.5, 61.875, [0.5, 1, 3], [0.5, 1, 2, 3]],
    ['a 2.5× telephoto, close enough to need no 2×', 0.5, 60, [0.5, 1, 2.5], [0.5, 1, 2.5]],
    ['a 5× telephoto', 0.5, 75, [0.5, 1, 5], [0.5, 1, 2, 5]],
    ['ultra-wide and main', 0.5, 61.875, [0.5, 1], [0.5, 1, 2]],
    ['one lens', 1, 123.75, [1], [1, 2]],
  ])('iPhone with %s', (_name, min, max, lenses, expected) => {
    expect(buttons(min, max, lenses)).toEqual(expected);
  });

  it('uses the widest zoom, 1, 2 and 5 where the platform names no lenses', () => {
    expect(buttons(0.67, 30, null)).toEqual([0.67, 1, 2, 5]);
    expect(buttons(1, 4, null)).toEqual([1, 2]);
  });

  it('has one button for a camera that cannot zoom', () => {
    expect(buttons(1, 1, null)).toEqual([1]);
  });

  it('never shows two buttons with the same label', () => {
    expect(buttons(0.98, 10, null)).toEqual([0.98, 2, 5]);
  });

  it('leaves out lenses past the useful range', () => {
    expect(buttons(0.5, 100, [0.5, 1, 2, 12])).toEqual([0.5, 1, 2]);
    expect(usableRange({ min: 0.5, max: 100 }).max).toBe(MAX_ZOOM);
  });
});

describe('the live value', () => {
  it('sits on the last button at or below the zoom', () => {
    const stops = [0.5, 1, 2, 5];
    expect(
      [0.5, 0.94, 0.96, 1, 1.94, 1.96, 4.9, 10].map((z) => activeStop(stops, toTenths(z)))
    ).toEqual([0, 0, 1, 1, 1, 2, 2, 3]);
  });

  it('is written as the system cameras do, and read out in full', () => {
    expect([0.5, 1, 1.44, 2.5, 10].map((z) => zoomLabel(toTenths(z)))).toEqual([
      '.5',
      '1',
      '1.4',
      '2.5',
      '10',
    ]);
    expect(zoomLabel(15, ',')).toBe('1,5');
    expect(spokenZoom(5)).toBe('0.5 times');
    expect(spokenZoom(5, ',')).toBe('0,5 times');
    expect(spokenZoom(100)).toBe('10 times');
  });
});

describe('steps for a screen reader', () => {
  const range = { min: 0.5, max: 8 };
  it('goes through round values and stops at both ends', () => {
    const up = [0.5];
    while (up.at(-1)! < range.max) up.push(stepZoom(up.at(-1)!, 1, range));
    expect(up).toEqual([0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8]);
    const down = [8];
    while (down.at(-1)! > range.min) down.push(stepZoom(down.at(-1)!, -1, range));
    expect(down).toEqual([...up].reverse());
    expect(stepZoom(8, 1, range)).toBe(8);
    expect(stepZoom(0.5, -1, range)).toBe(0.5);
  });

  it('goes to the nearest round value after a pinch', () => {
    expect(stepZoom(1.73, 1, range)).toBe(2);
    expect(stepZoom(1.73, -1, range)).toBe(1.5);
  });
});

describe('ticks while zooming', () => {
  const detents = [0.5, 1, 2, 5, 10].map(toOctaves);
  /** Ticks felt over a movement through these zoom values. */
  const ticks = (path: number[]) => {
    let last: number | null = null;
    let count = 0;
    for (let i = 1; i < path.length; i++) {
      const r = detentTick(toOctaves(path[i - 1]!), toOctaves(path[i]!), detents, last);
      last = r.last;
      if (r.tick) count++;
    }
    return count;
  };

  it('ticks once at each button passed, both ways, and at the limit', () => {
    expect(ticks([1.2, 1.6, 1.9, 2.1, 2.6])).toBe(1);
    expect(ticks([2.6, 2.1, 1.9, 1.4, 1.1, 0.9])).toBe(2);
    expect(ticks([8, 9.5, 10, 10, 10])).toBe(1);
  });

  it('does not buzz when fingers tremble on a button', () => {
    expect(ticks([1.9, 2.02, 1.98, 2.01, 1.99, 2.02])).toBe(1);
    // Clearly away and back again is a second visit.
    expect(ticks([1.9, 2.02, 2.5, 2.2, 1.98])).toBe(2);
  });

  it('is quiet when leaving the button it started on', () => {
    expect(ticks([1, 1.05, 1.3])).toBe(0);
  });
});

it('ramps longer for a longer way, within limits', () => {
  expect(rampDuration(toOctaves(1), toOctaves(1.1))).toBe(200);
  expect(rampDuration(toOctaves(1), toOctaves(2))).toBe(270);
  expect(rampDuration(toOctaves(10), toOctaves(0.5))).toBe(450);
  expect(fromOctaves(toOctaves(5))).toBeCloseTo(5);
});

it('marks the scale from end to end, with the buttons’ values longer', () => {
  const marks = scaleTicks({ min: 0.5, max: 10 }, [0.5, 1, 2, 3]);
  expect(marks[0]).toEqual({ zoom: 0.5, major: true });
  expect(marks.at(-1)).toEqual({ zoom: 10, major: true });
  expect(marks.filter((m) => m.major).map((m) => m.zoom)).toEqual([0.5, 1, 2, 3, 10]);
  expect(new Set(marks.map((m) => toTenths(m.zoom))).size).toBe(marks.length);
});
