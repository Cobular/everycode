import { cameraSettings } from '../web/camera';

/** A track whose camera takes a change only when told to. */
function phoneTrack(capabilities: object) {
  const sent: object[] = [];
  const finish: (() => void)[] = [];
  const track = {
    getCapabilities: () => capabilities,
    applyConstraints: ({ advanced }: { advanced: object[] }) => {
      sent.push(advanced[0]!);
      return new Promise<void>((resolve) => finish.push(resolve));
    },
  } as unknown as MediaStreamTrack;
  return { track, sent, finishOne: async () => finish.shift()!() };
}

// What Chrome reports for a Pixel's back camera, and for a Logitech C920.
const PIXEL = { torch: true, zoom: { min: 1, max: 8, step: 0.1 } };
const C920 = { zoom: { min: 100, max: 500, step: 1 } };

describe('cameraSettings on web', () => {
  it('sends only the latest zoom of a pinch while the camera is busy, and keeps the torch', async () => {
    const { track, sent, finishOne } = phoneTrack(PIXEL);
    const settings = cameraSettings(track, jest.fn());
    settings.set({ torch: true, zoom: 1 });
    for (const zoom of [1.2, 1.7, 2.4]) settings.set({ zoom });
    expect(sent).toEqual([{ torch: true, zoom: 1 }]);
    await finishOne();
    await Promise.resolve();
    expect(sent).toEqual([
      { torch: true, zoom: 1 },
      { torch: true, zoom: 2.4 },
    ]);
  });

  it('counts a webcam’s zoom from its widest view', () => {
    const { track, sent } = phoneTrack(C920);
    cameraSettings(track, jest.fn()).set({ torch: true, zoom: 2 });
    expect(sent).toEqual([{ zoom: 200 }]);
  });
});
