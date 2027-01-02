import { act } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import type { DecodeOptions, ScanResult } from '@/core/scan-result';
import { scanResult, WIFI_SCAN } from '@/core/test-fixtures';
import { buildCreatedCode, type Code, planScan } from '@/core';

import type { Size } from '../geometry';
import { ScanScreen, type ScanScreenProps } from '../ScanScreen';
import type { CodeInView, DecodedImage, OpenedImage, Point, ScannerViewProps } from '../types';
import type { ImagePasteAndDropOptions } from '../useImagePasteAndDrop';
import type { OutlineItem } from '../ui/Outlines';

// An iPhone screenshot of a Wi-Fi QR code, and where the reader found the code in it.
const SHOT = { uri: 'file:///cache/ImagePicker/4A1C7B9E.png', width: 1170, height: 2532 };
const WIFI_IN_SHOT: ScanResult = {
  ...WIFI_SCAN,
  position: [
    { x: 285, y: 1166 },
    { x: 885, y: 1166 },
    { x: 885, y: 1766 },
    { x: 285, y: 1766 },
  ],
};
// Where Scan fits the photo: between its top bar and its card.
const FRAME = { x: 16, y: 103, width: 358, height: 506 };

const LINK_SCAN = scanResult({
  format: 'QRCode',
  symbology: 'QRCode',
  text: 'https://www.gov.uk/government/organisations/hm-revenue-customs',
  symbologyIdentifier: ']Q1',
});

// A photo of a desk with a Wi-Fi QR code and a product's EAN-13 on it.
const DESK = { uri: 'blob:http://localhost:8081/0b9e1f4c', width: 1600, height: 1200 };
const QR_ON_DESK: ScanResult = {
  ...WIFI_SCAN,
  position: [
    { x: 280, y: 360 },
    { x: 640, y: 360 },
    { x: 640, y: 720 },
    { x: 280, y: 720 },
  ],
};
const EAN_ON_DESK = scanResult({
  format: 'EAN13',
  symbology: 'EANUPC',
  text: '4006381333931',
  symbologyIdentifier: ']E0',
  position: [
    { x: 980, y: 480 },
    { x: 1338, y: 480 },
    { x: 1338, y: 681 },
    { x: 980, y: 681 },
  ],
});

type Pick = (
  options: DecodeOptions | undefined,
  onOpened: (image: OpenedImage) => void
) => Promise<DecodedImage | null>;

const mockPick = jest.fn<ReturnType<Pick>, Parameters<Pick>>();
const mockDecodeShared = jest.fn<Promise<ScanResult[]>, [OpenedImage]>();
const mockStore = {
  insertScan: jest.fn(async () => ({ code: { id: 'c0de' } })),
  rename: jest.fn(),
  listCodes: jest.fn(async () => ({ codes: mockLibrary })),
};
/** The library, most recently used first. */
let mockLibrary: Code[] = [];
const mockPush = jest.fn();
// An unfolded phone: the results are beside the camera.
let mockSplit = false;
let mockLocked = false;
const mockCamera: {
  active?: boolean;
  onCodes?: (codes: CodeInView[], frame: Size) => void;
  onCameraInfo?: ScannerViewProps['onCameraInfo'];
  zoom?: ScannerViewProps['zoom'];
} = {};
const mockFocusAt = jest.fn<Promise<void> | null, [Point]>();
type GestureConfig = {
  enabled?: boolean;
  onActivate?: (e: Point) => void;
  onUpdate?: (e: { scaleChange: number }) => void;
};
const mockGestures: Record<'pinch' | 'tap' | 'longPress', GestureConfig> = {
  pinch: {},
  tap: {},
  longPress: {},
};
const mockSheet: { open: boolean[]; onDismiss?: () => void } = { open: [] };
const mockOutlines: { items: readonly OutlineItem[] } = { items: [] };
const mockPaste: { options?: ImagePasteAndDropOptions } = {};

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useIsFocused: () => true,
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/data/StoreProvider', () => ({
  useCodeStore: () => mockStore,
  useLibraryRevision: () => 0,
  notifyLibraryChanged: jest.fn(),
}));
jest.mock('@/wide/useIsSplit', () => ({ useIsSplit: () => mockSplit }));
jest.mock('@/lock/LibraryLock', () => ({ useLibraryLock: () => ({ locked: mockLocked }) }));
jest.mock('@/render', () => ({ StoredCodeImage: () => null }));
jest.mock('@/ui/KeyboardScrollView', () => ({
  KeyboardScrollView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../ScannerView', () => ({
  ScannerView: ({ ref, ...props }: ScannerViewProps) => {
    const { useImperativeHandle } = jest.requireActual('react');
    useImperativeHandle(ref, () => ({ focusAt: mockFocusAt }));
    Object.assign(mockCamera, props);
    return null;
  },
}));
jest.mock('../useCameraPermission', () => ({
  useCameraPermission: () => ({
    status: 'granted',
    request: jest.fn(),
    openSettings: jest.fn(),
    canOpenSettings: true,
  }),
}));
jest.mock('../pickImage', () => ({
  pickAndDecodeImage: (...args: Parameters<Pick>) => mockPick(...args),
  decodeSharedImage: (image: OpenedImage) => mockDecodeShared(image),
  releaseImage: jest.fn(),
}));
jest.mock('../useScanFeedback', () => ({ useScanFeedback: () => () => {} }));
jest.mock('../useImagePasteAndDrop', () => ({
  useImagePasteAndDrop: (options: ImagePasteAndDropOptions) => {
    mockPaste.options = options;
    return { dragging: false };
  },
}));
jest.mock('../performAction', () => ({ performCardAction: jest.fn() }));
// The native button draws its label outside React's tree; the web one keeps it in reach.
jest.mock('@/ui/Button', () => jest.requireActual('@/ui/Button.web'));
jest.mock('../ui/DockedCard', () => ({
  DockedCard: ({ children }: { children: unknown }) => children,
}));
// Gestures need the native module; the tests call what each one does.
jest.mock('react-native-gesture-handler', () => ({
  usePinchGesture: (config: GestureConfig) => (mockGestures.pinch = config),
  useTapGesture: (config: GestureConfig) => (mockGestures.tap = config),
  useLongPressGesture: (config: GestureConfig) => {
    // The zoom control has a hold of its own, with a duration.
    if (!('minDuration' in config)) mockGestures.longPress = config;
    return config;
  },
  usePanGesture: () => ({}),
  useSimultaneousGestures: () => ({}),
  useCompetingGestures: () => ({}),
  GestureDetector: ({ children }: { children: unknown }) => children,
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('../test-reanimated'),
}));
// The native sheet: shows its content while open, and reports a swipe through onDismiss.
jest.mock('../ui/ResultSheet', () => ({
  ResultSheet: ({
    open,
    onDismiss,
    children,
  }: {
    open: boolean;
    onDismiss(): void;
    children: React.ReactNode;
  }) => {
    mockSheet.open.push(open);
    mockSheet.onDismiss = onDismiss;
    return open ? children : null;
  },
}));
jest.mock('../ui/Outlines', () => ({
  Outlines: ({ items }: { items: readonly OutlineItem[] }) => {
    mockOutlines.items = items;
    return null;
  },
}));
jest.mock('@/ui/GlassButton', () => {
  const { Pressable, View } = jest.requireActual('react-native');
  return {
    GlassButton: ({ children, ...props }: { children: React.ReactNode }) => (
      <Pressable {...props}>{children}</Pressable>
    ),
    GlassSurface: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

function pressable(instance: TestInstance): TestInstance {
  let at: TestInstance | null = instance;
  while (at && typeof at.props.onClick !== 'function' && typeof at.props.onPress !== 'function') {
    at = at.parent;
  }
  if (!at) throw new Error('nothing to press');
  return at;
}

async function press(root: ReturnType<typeof createRoot>, label: string) {
  const [button] = root.container.queryAll((i) => i.props.accessibilityLabel === label);
  if (!button) throw new Error(`no ${label} button`);
  const { onPress, onClick } = pressable(button).props;
  await act(async () => (onPress ?? onClick)());
}

const photoOnScreen = (root: ReturnType<typeof createRoot>, uri = SHOT.uri) =>
  root.container.queryAll((i) => i.type === 'Image' && i.props.source?.uri === uri)[0];

const showsText = (root: ReturnType<typeof createRoot>, text: string) =>
  root.container.queryAll((i) => i.children.includes(text)).length > 0;

/** Lays out the photo's frame, as the native layout would. */
async function layOutPhoto(root: ReturnType<typeof createRoot>, uri = SHOT.uri) {
  let frame: TestInstance | null = photoOnScreen(root, uri) ?? null;
  while (frame && typeof frame.props.onLayout !== 'function') frame = frame.parent;
  await act(async () => frame!.props.onLayout({ nativeEvent: { layout: FRAME } }));
}

const tapFrame = (at: Point) => act(async () => mockGestures.tap.onActivate!(at));

const roots: ReturnType<typeof createRoot>[] = [];
async function render(props?: ScanScreenProps) {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(<ScanScreen {...props} />));
  return root;
}

beforeEach(() => {
  mockSplit = false;
  mockLocked = false;
  mockLibrary = [];
  mockPush.mockClear();
  mockPick.mockReset();
  mockDecodeShared.mockReset();
  mockFocusAt.mockReset();
  mockStore.insertScan.mockClear();
  mockStore.listCodes.mockClear();
  mockSheet.open = [];
  mockOutlines.items = [];
});
// Unmounting stops timers still running, such as a camera code waiting to be saved.
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()));
});

describe('Scan from a photo', () => {
  it('shows the photo in the camera’s place, outlines its code, and goes back to the camera', async () => {
    const root = await render();
    expect(mockCamera.active).toBe(true);

    // A link on the camera first: its card is up.
    const link: CodeInView = {
      id: '1',
      result: LINK_SCAN,
      corners: [
        { x: 120, y: 300 },
        { x: 270, y: 300 },
        { x: 270, y: 450 },
        { x: 120, y: 450 },
      ],
    };
    await act(async () => mockCamera.onCodes!([link], { width: 720, height: 1280 }));
    expect(showsText(root, 'QR Code · Link')).toBe(true);

    let finishReading!: () => void;
    mockPick.mockImplementationOnce(async (_options, onOpened) => {
      onOpened(SHOT);
      await new Promise<void>((resolve) => (finishReading = resolve));
      return { ...SHOT, results: [WIFI_IN_SHOT] };
    });
    mockSheet.open = [];
    await press(root, 'Scan from a photo');

    // Shown at once, while it is read: the camera is off and a spinner takes the card's place.
    expect(photoOnScreen(root)).toBeDefined();
    expect(mockCamera.active).toBe(false);
    expect(showsText(root, 'QR Code · Link')).toBe(false);
    expect(root.container.queryAll((i) => i.type === 'ActivityIndicator')).toHaveLength(1);

    await layOutPhoto(root);
    await act(async () => finishReading());

    expect(root.container.queryAll((i) => i.type === 'ActivityIndicator')).toHaveLength(0);
    expect(showsText(root, 'Hollow Oak Guest')).toBe(true);
    expect(mockStore.insertScan).toHaveBeenCalledWith(
      { result: WIFI_IN_SHOT, source: 'photo' },
      { merge: true }
    );
    // The outline sits on the code in the photo, fitted whole into its frame.
    const [outline] = mockOutlines.items;
    expect(mockOutlines.items).toHaveLength(1);
    expect(outline).toMatchObject({ id: 'photo-0', label: 'QR Code · Wi-Fi' });
    const scale = FRAME.height / SHOT.height;
    const left = FRAME.x + (FRAME.width - SHOT.width * scale) / 2;
    expect(outline!.corners[0].x).toBeCloseTo(left + 285 * scale);
    expect(outline!.corners[0].y).toBeCloseTo(FRAME.y + 1166 * scale);
    // The sheet swapped its content and never closed in between.
    expect(mockSheet.open).not.toContain(false);

    await press(root, 'Close photo');
    expect(photoOnScreen(root)).toBeUndefined();
    expect(mockCamera.active).toBe(true);
    expect(mockOutlines.items).toEqual([]);
    expect(showsText(root, 'Hollow Oak Guest')).toBe(false);
  });

  it('keeps a photo with no code up with "No code found" until its card is swiped away', async () => {
    jest.useFakeTimers();
    try {
      const root = await render();
      mockPick.mockImplementationOnce(async (_options, onOpened) => {
        onOpened(SHOT);
        return { ...SHOT, results: [] };
      });
      await press(root, 'Scan from a photo');

      expect(photoOnScreen(root)).toBeDefined();
      await act(async () => jest.advanceTimersByTime(5000));
      expect(showsText(root, 'No code found')).toBe(true);
      expect(mockStore.insertScan).not.toHaveBeenCalled();

      await act(async () => mockSheet.onDismiss!());
      expect(photoOnScreen(root)).toBeUndefined();
      expect(mockCamera.active).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('selects a code tapped in the photo', async () => {
    const root = await render();
    mockPick.mockImplementationOnce(async (_options, onOpened) => {
      onOpened(DESK);
      return { ...DESK, results: [QR_ON_DESK, EAN_ON_DESK] };
    });
    await press(root, 'Scan from a photo');
    await layOutPhoto(root, DESK.uri);
    expect(showsText(root, 'Open 1')).toBe(true);

    // The EAN-13's centre, (1159, 580) in the photo, where the photo is fitted into FRAME.
    const scale = FRAME.width / DESK.width;
    const top = FRAME.y + (FRAME.height - DESK.height * scale) / 2;
    await tapFrame({ x: FRAME.x + 1159 * scale, y: top + 580 * scale });

    expect(showsText(root, 'Open 2')).toBe(true);
    expect(mockOutlines.items.find((o) => o.selected)).toMatchObject({
      id: 'photo-1',
      label: 'EAN-13',
    });
    // There is no camera to focus behind a photo.
    await tapFrame({ x: FRAME.x + 4, y: top + 4 });
    expect(mockFocusAt).not.toHaveBeenCalled();
    expect(mockGestures.pinch.enabled).toBe(false);
  });

  it('reads images pasted several at once as before, without opening them', async () => {
    const root = await render();
    const pasted = { ...SHOT, uri: 'blob:http://localhost:8081/5d2a', results: [WIFI_IN_SHOT] };
    await act(async () => mockPaste.options!.onDecoded(pasted, false));

    expect(photoOnScreen(root, pasted.uri)).toBeUndefined();
    expect(showsText(root, 'Hollow Oak Guest')).toBe(true);
    expect(mockStore.insertScan).toHaveBeenCalledWith(
      { result: WIFI_IN_SHOT, source: 'paste' },
      { merge: true }
    );
  });
});

describe('Zoom and focus on the frame', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const LINK_IN_VIEW: CodeInView = {
    id: '1',
    result: LINK_SCAN,
    corners: [
      { x: 120, y: 300 },
      { x: 270, y: 300 },
      { x: 270, y: 450 },
      { x: 120, y: 450 },
    ],
  };
  const marks = (root: ReturnType<typeof createRoot>) =>
    root.container.queryAll((i) => i.props.testID === 'focus-mark');

  it('focuses where an empty part of the frame is tapped, and leaves the card up', async () => {
    mockFocusAt.mockReturnValue(new Promise(() => {}));
    const root = await render();
    await act(async () => mockCamera.onCodes!([LINK_IN_VIEW], { width: 720, height: 1280 }));
    await tapFrame({ x: 60, y: 620 });
    expect(mockFocusAt).toHaveBeenCalledWith({ x: 60, y: 620 });
    expect(marks(root)).toHaveLength(1);
    expect(showsText(root, 'QR Code · Link')).toBe(true);
  });

  it('shows no mark where the camera cannot focus on a point', async () => {
    mockFocusAt.mockReturnValue(null);
    const root = await render();
    await tapFrame({ x: 60, y: 620 });
    expect(marks(root)).toHaveLength(0);
  });

  it('brings a card that was swiped down back when its code is tapped, without focusing', async () => {
    const root = await render();
    await act(async () => mockCamera.onCodes!([LINK_IN_VIEW], { width: 720, height: 1280 }));
    await act(async () => mockSheet.onDismiss!());
    expect(mockSheet.open.at(-1)).toBe(false);
    await tapFrame({ x: 200, y: 380 });
    expect(mockSheet.open.at(-1)).toBe(true);
    expect(showsText(root, 'QR Code · Link')).toBe(true);
    expect(mockFocusAt).not.toHaveBeenCalled();
  });

  it('pinches from the zoom it is at, and stops at 10× and at the widest lens', async () => {
    await render();
    // An iPhone 16 Pro's back camera.
    await act(async () =>
      mockCamera.onCameraInfo!({
        hasTorch: true,
        zoom: { min: 0.5, max: 61.4, lenses: [0.5, 1, 5] },
      })
    );
    const { onUpdate } = mockGestures.pinch;
    onUpdate!({ scaleChange: 1.5 });
    onUpdate!({ scaleChange: 2 });
    expect(mockCamera.zoom!.get()).toBeCloseTo(3);
    onUpdate!({ scaleChange: 40 });
    expect(mockCamera.zoom!.get()).toBeCloseTo(10);
    // No dead travel on the way back from a limit.
    onUpdate!({ scaleChange: 0.5 });
    expect(mockCamera.zoom!.get()).toBeCloseTo(5);
    onUpdate!({ scaleChange: 0.01 });
    expect(mockCamera.zoom!.get()).toBeCloseTo(0.5);
  });
});

describe('Images shared into the app', () => {
  const TICKET = { uri: 'file:///cache/everycode-shared-2', width: 1080, height: 2340 };
  const shared = (...images: OpenedImage[]) => ({ images, onClose: jest.fn() });

  it('reads one as from a photo, without the camera, and closes', async () => {
    mockCamera.active = undefined;
    mockDecodeShared.mockResolvedValueOnce([WIFI_IN_SHOT]);
    const images = shared(SHOT);
    const root = await render({ shared: images });
    expect(photoOnScreen(root)).toBeDefined();
    expect(mockCamera.active).toBeUndefined();
    expect(showsText(root, 'Hollow Oak Guest')).toBe(true);
    expect(mockStore.insertScan).toHaveBeenCalledWith(
      { result: WIFI_IN_SHOT, source: 'share' },
      { merge: true }
    );
    // The sheet goes first, then the screen under it.
    await press(root, 'Close photo');
    expect(mockSheet.open.at(-1)).toBe(false);
    expect(images.onClose).not.toHaveBeenCalled();
    await act(async () => mockSheet.onDismiss!());
    expect(images.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the sheet is swiped away, with or without a code', async () => {
    for (const results of [[WIFI_IN_SHOT], []]) {
      mockDecodeShared.mockResolvedValueOnce(results);
      const images = shared(SHOT);
      const root = await render({ shared: images });
      expect(showsText(root, 'No code found')).toBe(results.length === 0);
      await act(async () => mockSheet.onDismiss!());
      expect(images.onClose).toHaveBeenCalledTimes(1);
    }
  });

  it('reads several in turn, then lists every code', async () => {
    let readFirst!: (results: ScanResult[]) => void;
    mockDecodeShared
      .mockImplementationOnce(() => new Promise((resolve) => (readFirst = resolve)))
      .mockResolvedValueOnce([LINK_SCAN])
      .mockRejectedValueOnce(new Error('Could not read an image'));
    const images = shared(SHOT, TICKET, { ...TICKET, uri: 'file:///cache/everycode-shared-3' });
    const root = await render({ shared: images });
    expect(showsText(root, '1 of 3')).toBe(true);
    expect(root.container.queryAll((i) => i.type === 'ActivityIndicator')).toHaveLength(1);

    await act(async () => readFirst([WIFI_IN_SHOT]));
    expect(showsText(root, 'No code in 1 of 3')).toBe(true);
    expect(showsText(root, 'Batch · 2 codes')).toBe(true);
    expect(mockStore.insertScan).toHaveBeenCalledTimes(2);

    const [done] = root.container.queryAll((i) => i.children.includes('Done'));
    const { onPress, onClick } = pressable(done!).props;
    await act(async () => (onPress ?? onClick)());
    await act(async () => mockSheet.onDismiss!());
    expect(images.onClose).toHaveBeenCalledTimes(1);
  });

  it('says "No code found" when none of several has one', async () => {
    mockDecodeShared.mockResolvedValue([]);
    const root = await render({ shared: shared(SHOT, TICKET) });
    expect(showsText(root, 'No code found')).toBe(true);
    expect(showsText(root, '2 images')).toBe(true);
    expect(mockStore.insertScan).not.toHaveBeenCalled();
  });
});

describe('Split view', () => {
  const at = Date.parse('2026-12-31T09:41:00Z');
  const scanned = (result: ScanResult, id: string) =>
    planScan({ result, source: 'camera', at }, undefined, { newId: () => id }).code;
  const card = buildCreatedCode(
    { format: 'code128', text: '21234000512345', name: 'Library card' },
    { id: 'card', at }
  );

  const inView = (...results: ScanResult[]): CodeInView[] =>
    results.map((result, i) => ({
      id: String(i),
      result,
      corners: [
        { x: 120, y: 300 },
        { x: 270, y: 300 },
        { x: 270, y: 450 },
        { x: 120, y: 450 },
      ],
    }));
  const see = (...results: ScanResult[]) =>
    act(async () => mockCamera.onCodes!(inView(...results), { width: 720, height: 1280 }));
  const pressText = async (root: ReturnType<typeof createRoot>, text: string) => {
    const [label] = root.container.queryAll((i) => i.children.includes(text));
    if (!label) throw new Error(`no ${text}`);
    const { onPress, onClick } = pressable(label).props;
    await act(async () => (onPress ?? onClick)());
  };
  const count = (root: ReturnType<typeof createRoot>, text: string) =>
    root.container.queryAll((i) => i.children.includes(text)).length;

  beforeEach(() => {
    mockSplit = true;
    mockSheet.open = [];
    mockLibrary = [scanned(WIFI_SCAN, 'wifi'), card];
  });

  it('shows Recent until a code is read, then the code above the others', async () => {
    const root = await render();
    expect(showsText(root, 'Recent')).toBe(true);
    expect(showsText(root, 'Hollow Oak Guest')).toBe(true);
    expect(showsText(root, 'Library card')).toBe(true);

    await see(WIFI_SCAN);
    // Its name as the title and as the network's, but no longer in Recent.
    expect(count(root, 'Hollow Oak Guest')).toBe(2);
    expect(showsText(root, 'Library card')).toBe(true);
    // The password is masked until asked for, and the rest is in Details.
    expect(showsText(root, 'sourdough-starter')).toBe(false);
    expect(showsText(root, 'Hidden network')).toBe(false);
    await press(root, 'Show Password');
    expect(showsText(root, 'sourdough-starter')).toBe(true);
    // No sheet comes up over the camera.
    expect(mockSheet.open).not.toContain(true);

    await pressText(root, 'Details');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/code/[id]', params: { id: 'c0de' } });
  });

  it.each([
    ['android', 47],
    ['ios', 0],
  ] as const)('keeps the camera clear of the status bar over both halves (%s)', async (os, top) => {
    const platform = jest.replaceProperty(Platform, 'OS', os);
    const root = await render();
    const tops = root.container
      .queryAll((i) => i.type === 'View')
      .map((i) => StyleSheet.flatten(i.props.style))
      .filter((style) => style?.overflow === 'hidden' && style.marginTop !== undefined)
      .map((style) => style.marginTop);
    expect(tops).toEqual([top]);
    platform.restore();
  });

  it('opens a code from Recent', async () => {
    const root = await render();
    await press(root, 'Library card, Code 128 · Text · created');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/code/[id]', params: { id: 'card' } });
  });

  it('lists several codes, and selects one from the list', async () => {
    const root = await render();
    await see(QR_ON_DESK, EAN_ON_DESK);
    // In the capsule over the camera, and over the list.
    expect(count(root, '2 codes in view')).toBe(2);
    expect(showsText(root, 'Open 1')).toBe(true);
    await pressText(root, '4006381333931');
    expect(showsText(root, 'Open 2')).toBe(true);
    await pressText(root, 'Save all 2');
    expect(mockStore.insertScan).toHaveBeenCalledTimes(2);
  });

  it('counts a batch without Recent, and ends it with Done', async () => {
    const root = await render();
    await press(root, 'Batch');
    expect(showsText(root, 'Recent')).toBe(true);
    await see(WIFI_SCAN);
    await see();
    await see(WIFI_SCAN, EAN_ON_DESK);
    expect(showsText(root, 'Batch · 2 codes')).toBe(true);
    expect(showsText(root, '×2')).toBe(true);
    expect(showsText(root, 'Recent')).toBe(false);
    await pressText(root, 'Done');
    expect(showsText(root, 'Recent')).toBe(true);
  });

  it('keeps the result as the phone folds and unfolds', async () => {
    const root = await render();
    await see(WIFI_SCAN);
    const fold = async (closed: boolean) => {
      mockSplit = !closed;
      await act(async () => root.render(<ScanScreen key="scan" />));
    };
    await act(async () => root.render(<ScanScreen key="scan" />));
    await see(WIFI_SCAN);

    await fold(true);
    expect(mockSheet.open.at(-1)).toBe(true);
    expect(showsText(root, 'Hollow Oak Guest')).toBe(true);

    // The sheet closes by itself: nobody swiped it away, so the result stays.
    await fold(false);
    expect(mockSheet.open.at(-1)).toBe(false);
    await act(async () => mockSheet.onDismiss!());
    expect(count(root, 'Hollow Oak Guest')).toBe(2);
    await fold(true);
    expect(mockSheet.open.at(-1)).toBe(true);
  });

  it('keeps a batch going as the phone unfolds', async () => {
    mockSplit = false;
    const root = await render();
    await press(root, 'Batch');
    await see(WIFI_SCAN);
    expect(mockSheet.open.at(-1)).toBe(true);
    mockSplit = true;
    await act(async () => root.render(<ScanScreen />));
    await act(async () => mockSheet.onDismiss!());
    expect(showsText(root, 'Batch · 1 code')).toBe(true);
  });

  it('hides Recent while the library is locked', async () => {
    mockLocked = true;
    const root = await render();
    expect(mockStore.listCodes).not.toHaveBeenCalled();
    expect(showsText(root, 'Library card')).toBe(false);
  });

  it('says so when the library is empty', async () => {
    mockLibrary = [];
    expect(showsText(await render(), 'No codes yet')).toBe(true);
  });

  it('shows every field and the text in the wide layout, and opens Details beside it', async () => {
    mockSplit = false;
    const onOpenCode = jest.fn();
    const root = await render({ embedded: { onOpenCode } });
    await see(WIFI_SCAN);
    expect(showsText(root, 'Hidden network')).toBe(true);
    expect(showsText(root, 'Text · 59 Characters')).toBe(true);
    expect(showsText(root, 'sourdough-starter')).toBe(false);
    await pressText(root, 'Details');
    expect(onOpenCode).toHaveBeenCalledWith('c0de');
    expect(mockPush).not.toHaveBeenCalled();
  });
});
