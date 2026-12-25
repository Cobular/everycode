// A tapped zoom button shows its value at once, while the camera glides there.
import { act } from 'react';
import { createRoot } from 'test-renderer';

import { useZoom, type ZoomHandle } from '../useZoom';

const mockRamp: { finish?: (finished: boolean) => void } = {};

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('../test-reanimated'),
  // A ramp that has just set off: the value is still where it was, at 1× (0 octaves).
  withTiming: (_to: number, _config: unknown, done?: (finished: boolean) => void) => {
    mockRamp.finish = done;
    return 0;
  },
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: () => {} }));
jest.mock('../haptics', () => ({ hapticSegment: () => {} }));

async function zoomHandle(): Promise<ZoomHandle> {
  let handle: ZoomHandle | undefined;
  function Probe() {
    handle = useZoom({ min: 0.5, max: 20, lenses: [0.5, 1, 5] });
    return null;
  }
  await act(async () => createRoot().render(<Probe />));
  return handle!;
}

it('shows where a ramp is going while the camera is still on its way', async () => {
  const zoom = await zoomHandle();
  zoom.rampTo(5);
  expect(zoom.shown.get()).toBeCloseTo(5);
  expect(zoom.value.get()).toBeCloseTo(1);
});

it('shows the live zoom again once a finger takes over', async () => {
  const zoom = await zoomHandle();
  zoom.rampTo(5);
  zoom.moveBy(1);
  expect(zoom.shown.get()).toBeCloseTo(2);
});

it('keeps showing the newer target when a ramp is overtaken by another', async () => {
  const zoom = await zoomHandle();
  zoom.rampTo(5);
  const finishFirst = mockRamp.finish!;
  zoom.rampTo(2);
  finishFirst(false);
  expect(zoom.shown.get()).toBeCloseTo(2);
});

it('steps on from the target, not from wherever the ramp has got to', async () => {
  const zoom = await zoomHandle();
  zoom.step(1);
  zoom.step(1);
  expect(zoom.shown.get()).toBeCloseTo(2);
});
