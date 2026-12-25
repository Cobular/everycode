import { act } from 'react';
import { TextInput } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { type DataType, FIELD_SPECS } from '@/core';

import { EditorScreen } from './EditorScreen';
import { EditorSessionProvider } from './EditorSession';

let mockParams: Record<string, string> = {};
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};

// The native header and its toolbar draw nothing here.
jest.mock('expo-router', () => {
  const nothing = () => () => null;
  const Toolbar = Object.assign(nothing(), { Button: nothing(), Menu: nothing() });
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    Stack: { Screen: nothing(), Toolbar },
  };
});
// The Reanimated babel plugin asks about a `.value` in a style (colors.value) in dev, and
// KeyboardScrollView wraps a list's ScrollView when it loads.
jest.mock('react-native-reanimated', () => ({
  getUseOfValueInStyleWarning: () => undefined,
  createAnimatedComponent: <T,>(component: T) => component,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/data/StoreProvider', () => ({
  useCodeStore: () => null,
  useStoreState: () => ({ status: 'failed' }),
  notifyLibraryChanged: jest.fn(),
}));
jest.mock('@/settings/SettingsProvider', () => {
  const settings = { addQuietZone: true };
  return { useSettings: () => ({ settings }) };
});
// SwiftUI views; the drawn web ones have the same labels and presses.
jest.mock('@/ui/Button', () => jest.requireActual('@/ui/Button.web'));
jest.mock('@expo/ui/community/segmented-control', () => ({ SegmentedControl: () => null }));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));
jest.mock('@/ui/NativeMenu', () => ({
  NativeMenu: ({ children }: { children: (open?: () => void) => React.ReactNode }) => children(),
}));
jest.mock('@/render', () => {
  const { renderCode } = jest.requireActual('@/core');
  return {
    CodeImage: () => null,
    renderCached: renderCode,
    exportCode: jest.fn(),
    printCode: jest.fn(),
    shareCode: jest.fn(),
  };
});

async function open(params: Record<string, string>) {
  mockParams = params;
  const root = createRoot();
  await act(async () =>
    root.render(
      <EditorSessionProvider>
        <EditorScreen />
      </EditorSessionProvider>
    )
  );
  const field = (label: string) => {
    const [found] = root.container.queryAll(
      (i) => i.type === 'TextInput' && i.props.accessibilityLabel === label
    );
    if (!found) throw new Error(`no ${label} field`);
    return found;
  };
  return { root, field };
}

/** Taps a view as a finger would: the nearest pressable at or above it answers. */
async function tap(target: TestInstance | null) {
  let at = target;
  while (at && typeof at.props.onClick !== 'function') at = at.parent;
  if (!at) return;
  await act(async () => at.props.onClick({ stopPropagation() {} }));
}

const TYPES = Object.keys(FIELD_SPECS) as DataType[];
/** Fields that are not typed into: switches, segmented controls and date pickers. */
const PICKED = new Set(['toggle', 'choice', 'datetime', 'yymmdd']);

describe('Editor fields', () => {
  const focus = TextInput.prototype.focus as jest.Mock;
  const focusedLabels = () =>
    focus.mock.contexts.map(
      (input) => (input as { props: { accessibilityLabel: string } }).props.accessibilityLabel
    );

  beforeEach(() => {
    focus.mockClear();
    // The Reanimated plugin warns about every `colors.value` in a style, a dev-only false alarm.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  // #47: only the text field itself took a tap, not its label or the row around it.
  it.each(TYPES)('%s: a tap anywhere in a row focuses its field', async (type) => {
    const { field } = await open({ type });
    const labels = [
      ...FIELD_SPECS[type].filter((spec) => !PICKED.has(spec.kind)).map((spec) => spec.label),
      'Payload',
    ];
    for (const label of labels) await tap(field(label).parent);
    expect(focusedLabels()).toEqual(labels);
  });

  it('lets screen readers reach the field, not the row around it', async () => {
    const { field } = await open({ type: 'wifi' });
    let row: TestInstance | null = field('Name').parent;
    while (row && typeof row.props.onClick !== 'function') row = row.parent;
    expect(row?.props.accessible).toBe(false);
  });
});
