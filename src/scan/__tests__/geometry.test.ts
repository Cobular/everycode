import type { ScanResult } from '@/core/scan-result';

import {
  boundsOf,
  containsPoint,
  expandCorners,
  frameToView,
  mapCorners,
  mapPoint,
  resultsToBox,
  resultsToView,
  toSvgPoints,
} from '../geometry';
import { frameSizeFor } from '../web/frameLoop';

const square = [
  { x: 100, y: 100 },
  { x: 200, y: 100 },
  { x: 200, y: 200 },
  { x: 100, y: 200 },
];

describe('frameToView', () => {
  it('cover: a 1280×720 frame in a 390×844 portrait view is scaled to the height and cropped', () => {
    const t = frameToView({ width: 1280, height: 720 }, { width: 390, height: 844 }, 'cover');
    expect(t.scale).toBeCloseTo(844 / 720);
    expect(t.offsetY).toBeCloseTo(0);
    // The scaled frame is wider than the view: centred, so it overflows equally both sides.
    expect(t.offsetX).toBeCloseTo((390 - 1280 * (844 / 720)) / 2);
    // The frame's centre lands on the view's centre.
    const centre = mapPoint({ x: 640, y: 360 }, t);
    expect(centre.x).toBeCloseTo(195);
    expect(centre.y).toBeCloseTo(422);
  });

  it('cover: an upright 720×1280 frame in a wider view is scaled to the width', () => {
    const t = frameToView({ width: 720, height: 1280 }, { width: 1000, height: 1000 }, 'cover');
    expect(t.scale).toBeCloseTo(1000 / 720);
    expect(t.offsetX).toBeCloseTo(0);
    expect(mapPoint({ x: 0, y: 640 }, t)).toEqual({ x: 0, y: expect.closeTo(500) });
  });

  it('contain: a photo is letterboxed and fully visible', () => {
    const t = frameToView({ width: 4000, height: 3000 }, { width: 800, height: 800 }, 'contain');
    expect(t.scale).toBeCloseTo(0.2);
    expect(t.offsetX).toBeCloseTo(0);
    expect(t.offsetY).toBeCloseTo(100);
    expect(mapPoint({ x: 4000, y: 3000 }, t)).toEqual({ x: 800, y: 700 });
  });

  it('mirrored: x is flipped across the view (a selfie camera shown as a mirror)', () => {
    const t = frameToView({ width: 640, height: 480 }, { width: 640, height: 480 }, 'cover', true);
    expect(mapPoint({ x: 100, y: 50 }, t)).toEqual({ x: 540, y: 50 });
  });

  it('an empty frame maps everything to the origin instead of dividing by zero', () => {
    const t = frameToView({ width: 0, height: 0 }, { width: 300, height: 300 });
    expect(mapPoint({ x: 5, y: 5 }, t)).toEqual({ x: 0, y: 0 });
  });
});

describe('resultsToView', () => {
  it('maps each result’s four corners in order', () => {
    const result = { position: square } as unknown as ScanResult;
    const [corners] = resultsToView(
      [result],
      { width: 400, height: 400 },
      { width: 200, height: 200 }
    );
    expect(corners).toEqual([
      { x: 50, y: 50 },
      { x: 100, y: 50 },
      { x: 100, y: 100 },
      { x: 50, y: 100 },
    ]);
  });

  it('pads missing corners rather than failing', () => {
    const t = frameToView({ width: 10, height: 10 }, { width: 10, height: 10 });
    expect(mapCorners([{ x: 1, y: 2 }], t)[3]).toEqual({ x: 0, y: 0 });
  });
});

describe('resultsToBox', () => {
  // A QR code in an iPhone screenshot, shown between Scan's top bar and its card.
  const shot = { width: 1170, height: 2532 };
  const box = { x: 16, y: 103, width: 358, height: 506 };
  const qr = {
    position: [
      { x: 285, y: 1166 },
      { x: 885, y: 1166 },
      { x: 885, y: 1766 },
      { x: 285, y: 1766 },
    ],
  } as unknown as ScanResult;

  it('fits the photo whole in the box and maps corners into the view', () => {
    const [corners] = resultsToBox([qr], shot, box);
    const scale = 506 / 2532;
    const left = 16 + (358 - 1170 * scale) / 2;
    expect(corners![0].x).toBeCloseTo(left + 285 * scale);
    expect(corners![0].y).toBeCloseTo(103 + 1166 * scale);
    expect(corners![2].x).toBeCloseTo(left + 885 * scale);
    expect(corners![2].y).toBeCloseTo(103 + 1766 * scale);
  });

  it('draws nothing until the photo’s size is known', () => {
    expect(resultsToBox([qr], { width: 0, height: 0 }, box)).toEqual([]);
  });
});

describe('outline helpers', () => {
  it('boundsOf', () => {
    expect(boundsOf(square)).toEqual({ x: 100, y: 100, width: 100, height: 100 });
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('containsPoint works for a rotated outline', () => {
    const diamond = [
      { x: 150, y: 50 },
      { x: 250, y: 150 },
      { x: 150, y: 250 },
      { x: 50, y: 150 },
    ];
    expect(containsPoint(diamond, { x: 150, y: 150 })).toBe(true);
    expect(containsPoint(diamond, { x: 60, y: 60 })).toBe(false);
  });

  it('expandCorners pushes corners away from the centre', () => {
    const square = [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 20, y: 20 },
      { x: 10, y: 20 },
    ] as const;
    const out = expandCorners([square[0], square[1], square[2], square[3]], Math.SQRT2);
    expect(out[0].x).toBeCloseTo(9);
    expect(out[0].y).toBeCloseTo(9);
    expect(out[2].x).toBeCloseTo(21);
    expect(out[2].y).toBeCloseTo(21);
  });

  it('toSvgPoints', () => {
    expect(
      toSvgPoints([
        { x: 1.234, y: 5 },
        { x: 10, y: 20.05 },
      ])
    ).toBe('1.2,5 10,20.1');
  });
});

describe('frameSizeFor', () => {
  it('scales 1080p frames down to 720p, as on native', () => {
    expect(frameSizeFor(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(frameSizeFor(1080, 1920)).toEqual({ width: 720, height: 1280 });
  });

  it('leaves small frames alone', () => {
    expect(frameSizeFor(640, 480)).toEqual({ width: 640, height: 480 });
  });
});
