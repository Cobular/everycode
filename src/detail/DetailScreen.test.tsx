import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { type Code, formatName, scannedCodeFields } from '@/core';
import { WIFI_SCAN } from '@/core/test-fixtures';

import { DetailScreen } from './DetailScreen';

const NOW = new Date('2026-12-01T20:00:00Z');
const mockCode: Code = {
  id: '0b6f3c1e-7d1a-4c55-9a0e-2f1b8d7c6a01',
  kind: 'scanned',
  ...scannedCodeFields(WIFI_SCAN, NOW),
  name: null,
  notes: '',
  starred: false,
  renderOptions: null,
  copiedFromId: null,
  identity: 'qr:test',
  scanCount: 1,
  lastScannedAt: NOW.getTime(),
  lastUsedAt: NOW.getTime(),
  createdAt: NOW.getTime(),
  updatedAt: NOW.getTime(),
};

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };

const mockStore = { getCode: async () => mockCode, getScans: async () => [] };

// The native header and its toolbar (Stack.Screen, Stack.Toolbar) draw nothing here.
jest.mock('expo-router', () => {
  const nothing = () => () => null;
  const Toolbar = Object.assign(nothing(), { Button: nothing(), Menu: nothing() });
  return { useRouter: () => mockRouter, Stack: { Screen: nothing(), Toolbar } };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
// The Reanimated babel plugin asks about a `.value` in a style (colors.value) in dev, and
// KeyboardScrollView wraps a list's ScrollView when it loads.
jest.mock('react-native-reanimated', () => ({
  getUseOfValueInStyleWarning: () => undefined,
  createAnimatedComponent: <T,>(component: T) => component,
}));
jest.mock('./mainAction', () => ({ hasMainAction: () => false, runMainAction: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/data/StoreProvider', () => ({
  useCodeStore: () => mockStore,
  useLibraryRevision: () => 0,
  notifyLibraryChanged: jest.fn(),
}));
// The native button is a SwiftUI view; the drawn web one has the same label and press.
jest.mock('@/ui/Button', () => jest.requireActual('@/ui/Button.web'));
jest.mock('@/render', () => {
  const { View } = jest.requireActual('react-native');
  return {
    StoredCodeImage: ({ accessibilityLabel }: { accessibilityLabel: string }) => (
      <View accessibilityLabel={accessibilityLabel} />
    ),
    exportSourceFromCode: jest.fn(),
    shareCode: jest.fn(),
  };
});

const SHOW = { pathname: '/show/[id]', params: { id: mockCode.id } };

/** The nearest pressable at or above `instance`: what a tap on it would reach. */
function pressable(instance: TestInstance): TestInstance {
  let at: TestInstance | null = instance;
  while (at && typeof at.props.onClick !== 'function' && typeof at.props.onPress !== 'function') {
    at = at.parent;
  }
  if (!at) throw new Error('nothing to press');
  return at;
}

async function press(target: TestInstance) {
  const { onPress, onClick } = pressable(target).props;
  await act(async () => (onPress ?? onClick)());
}

describe('Detail screen', () => {
  async function render() {
    const root = createRoot();
    await act(async () => root.render(<DetailScreen id={mockCode.id} />));
    return root;
  }

  beforeEach(() => {
    mockRouter.push.mockClear();
    // The Reanimated plugin warns about every `colors.value` in a style, a dev-only false alarm.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('opens Show code when the displayed code is tapped, like the Show code button', async () => {
    const root = await render();
    const [tile] = root.container.queryAll(
      (i) => i.props.accessibilityLabel === `${formatName(mockCode.format)} code`
    );
    expect(tile).toBeDefined();
    await press(tile!);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith(SHOW);

    mockRouter.push.mockClear();
    const [button] = root.container.queryAll((i) => i.children.includes('Show code'));
    await press(button!);
    expect(mockRouter.push).toHaveBeenCalledWith(SHOW);
  });
});
