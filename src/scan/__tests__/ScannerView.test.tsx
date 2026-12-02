import { act } from 'react';
import { createRoot } from 'test-renderer';

import type { ScanResult } from '@/core/scan-result';
import { scanResult, WIFI_SCAN } from '@/core/test-fixtures';

import { ScannerView } from '../ScannerView';
import type { CodeInView } from '../types';

type FrameCallback = (results: ScanResult[], frame: { width: number; height: number }) => void;

const mockCamera = jest.fn();
let mockReadFrame: FrameCallback | null = null;

jest.mock('react-native-vision-camera', () => ({
  Camera: (props: object) => {
    mockCamera(props);
    return null;
  },
  useCameraDevice: () => ({
    hasTorch: false,
    minZoom: 1,
    maxZoom: 1,
    physicalDevices: [{ type: 'wide-angle-camera' }],
    zoomLensSwitchFactors: [],
  }),
  useCameraPermission: () => ({ hasPermission: true }),
}));
jest.mock('../../../modules/zxing', () => ({
  useZxingFrameOutput: ({ onResults }: { onResults: FrameCallback }) => {
    mockReadFrame = onResults;
    return {};
  },
}));

// Where the native reader found two codes in an upright 720×1280 frame.
const WIFI: ScanResult = {
  ...WIFI_SCAN,
  position: [
    { x: 104, y: 240 },
    { x: 266, y: 216 },
    { x: 291, y: 379 },
    { x: 127, y: 402 },
  ],
};
const ISBN = scanResult({
  format: 'EAN13',
  symbology: 'EANUPC',
  text: '9780306406157',
  symbologyIdentifier: ']E0',
  position: [
    { x: 375, y: 622 },
    { x: 623, y: 622 },
    { x: 629, y: 724 },
    { x: 380, y: 724 },
  ],
});
const FRAME = { width: 720, height: 1280 };

async function render(onCodes: (codes: CodeInView[]) => void) {
  const root = createRoot();
  await act(async () => root.render(<ScannerView onCodes={onCodes} />));
  // Laid out full screen on a 412×915 phone.
  const [view] = root.container.queryAll((i) => typeof i.props.onLayout === 'function');
  await act(async () =>
    view!.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 915 } } })
  );
  return root;
}

describe('ScannerView on iOS and Android', () => {
  beforeEach(() => jest.useFakeTimers({ now: 0 }));
  afterEach(() => jest.useRealTimers());

  it('reads frames upright for the screen, the way the preview is drawn', async () => {
    await render(jest.fn());
    // VisionCamera's default ('device') follows the phone's tilt, so frames came turned
    // whenever the phone and the screen disagreed, and every outline with them.
    expect(mockCamera).toHaveBeenLastCalledWith(
      expect.objectContaining({ orientationSource: 'interface' })
    );
  });

  it('reports each code in view coordinates and holds it through a missed frame', async () => {
    const onCodes = jest.fn<void, [CodeInView[]]>();
    await render(onCodes);
    await act(async () => mockReadFrame!([ISBN, WIFI], FRAME));
    jest.advanceTimersByTime(100);
    await act(async () => mockReadFrame!([ISBN], FRAME));
    const [[both], [missed]] = onCodes.mock.calls;
    expect(missed!.map((c) => c.id)).toEqual(both!.map((c) => c.id));
    expect(missed!.map((c) => c.result.text)).toEqual([WIFI.text, ISBN.text]);
    // The 720×1280 frame fills the 412×915 view: scaled to its height and centred.
    const scale = 915 / 1280;
    expect(both![0]!.corners[0].x).toBeCloseTo(104 * scale + (412 - 720 * scale) / 2);
    expect(both![0]!.corners[0].y).toBeCloseTo(240 * scale);
  });
});
