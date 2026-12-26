import { act } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { type DataType, FIELD_SPECS } from '@/core';

import { lightColors } from '@/ui/theme';

import { EditorScreen } from './EditorScreen';
import { EditorSessionProvider } from './EditorSession';
import { SETTLE_MS } from './useSettled';

let mockParams: Record<string, string> = {};
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};

let mockFontScale = 1;
const mockPreventRemove = jest.fn();

// The native header and its toolbar draw nothing here.
jest.mock('expo-router', () => {
  const nothing = () => () => null;
  const Toolbar = Object.assign(nothing(), { Button: nothing(), Menu: nothing() });
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ dispatch: jest.fn() }),
    usePreventRemove: (prevent: boolean) => mockPreventRemove(prevent),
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
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 402, height: 874, scale: 3, fontScale: mockFontScale }),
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

const roots: ReturnType<typeof createRoot>[] = [];

async function open(params: Record<string, string>) {
  mockParams = params;
  const root = createRoot();
  roots.push(root);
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

/** Types into a field, then pauses long enough for the code to be drawn. */
async function type(field: TestInstance, text: string) {
  await act(async () => field.props.onChangeText(text));
  await act(async () => jest.advanceTimersByTime(SETTLE_MS));
}

/** The message under the fields, and its colour. */
function noteIn(root: ReturnType<typeof createRoot>) {
  const [found] = root.container.queryAll((i) => i.props.accessibilityLiveRegion === 'polite');
  return found && [found.children[0], StyleSheet.flatten(found.props.style).color];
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
    jest.useFakeTimers();
    focus.mockClear();
    mockFontScale = 1;
    // The Reanimated plugin warns about every `colors.value` in a style, a dev-only false alarm.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(async () => {
    await act(async () => roots.splice(0).forEach((root) => root.unmount()));
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  // #47: only the text field itself took a tap, not its label or the row around it.
  it.each(TYPES)('%s: a tap anywhere in a row focuses its field', async (type) => {
    const { field } = await open({ type });
    const labels = [
      ...FIELD_SPECS[type].filter((spec) => !PICKED.has(spec.kind)).map((spec) => spec.label),
      'Code name',
      'Payload',
    ];
    for (const label of labels) await tap(field(label).parent);
    expect(focusedLabels()).toEqual(labels);
  });

  it('starts a new code in its first field, and an empty form can be left freely', async () => {
    const { root, field } = await open({ type: 'contact' });
    expect(field('First name').props.autoFocus).toBe(true);
    expect(root.container.queryAll((i) => i.props.autoFocus === true)).toHaveLength(1);
    expect(mockPreventRemove).toHaveBeenLastCalledWith(false);
  });

  it('asks before leaving once something is typed', async () => {
    const { field } = await open({ type: 'wifi' });
    await type(field('Password'), 'correct horse battery');
    expect(mockPreventRemove).toHaveBeenLastCalledWith(true);
  });

  it('Return walks the fields in order and is Done on the last', async () => {
    const { field } = await open({ type: 'contact' });
    const walk = ['First name', 'Last name', 'Company', 'Job title', 'Phone', 'Email', 'Website'];
    for (const label of walk) {
      expect(field(label).props.returnKeyType).toBe('next');
      await act(async () => field(label).props.onSubmitEditing());
    }
    expect(focusedLabels()).toEqual([...walk.slice(1), 'Address']);
  });

  // The bar's native button leaves the touch to whatever is around it: inside the row, a tap on
  // Next also focused the row's own field, and could leave the row holding the next touches.
  it('gives every keypad a Next or Done that is not part of its row', async () => {
    const { root, field } = await open({ type: 'product' });
    for (const label of ['Number', 'Payload']) {
      const id = field(label).props.inputAccessoryViewID;
      const [bar] = root.container.queryAll((i) => id && i.props.nativeID === id);
      expect(bar).toBeDefined();
      // iOS attaches the bar as it mounts: after the field, a field that starts focused has none.
      const mounted = root.container.queryAll((i) => i === bar || i === field(label));
      expect(mounted[0]).toBe(bar);
      await tap(bar!);
    }
    expect(focusedLabels()).toEqual([]);
  });

  it('skips the switch, the segments and the dates between two typed fields', async () => {
    const event = await open({ type: 'event' });
    await act(async () => event.field('Location').props.onSubmitEditing());
    expect(focusedLabels()).toEqual(['Notes']);
    const wifi = await open({ type: 'wifi' });
    expect(wifi.field('Password').props.returnKeyType).toBe('done');
  });

  it('says what is wrong under the field, in red once it is not just unfinished', async () => {
    const { root, field } = await open({ type: 'product' });
    const note = () => noteIn(root);
    expect(note()).toBeUndefined();
    await act(async () => field('Number').props.onFocus({}));
    await type(field('Number'), '5012');
    expect(note()).toEqual(['Use 12 or 13 characters', lightColors.secondaryText]);
    await act(async () => field('Number').props.onBlur({}));
    expect(note()).toEqual(['Use 12 or 13 characters', lightColors.destructive]);
    await act(async () => field('Number').props.onFocus({}));
    await type(field('Number'), '5012345678901');
    expect(note()).toEqual(['The check digit is wrong', lightColors.destructive]);
    await type(field('Number'), '5012345678900');
    expect(note()).toBeUndefined();
  });

  it('treats half a byte as unfinished, not as nothing typed', async () => {
    const { root, field } = await open({ type: 'bytes' });
    const note = () => noteIn(root);
    const [spec] = FIELD_SPECS.bytes;
    await act(async () => field(spec!.label).props.onFocus({}));
    await type(field(spec!.label), '48 6');
    expect(note()).toEqual(['Use pairs of hex digits', lightColors.secondaryText]);
    await type(field(spec!.label), '48 6Z');
    expect(note()).toEqual(['Use pairs of hex digits', lightColors.destructive]);
    await type(field(spec!.label), '48 65');
    expect(note()).toBeUndefined();
  });

  it('puts the label beside the value, and above it when the text is large', async () => {
    const direction = (field: TestInstance) =>
      StyleSheet.flatten(field.parent?.props.style)?.flexDirection ?? 'column';
    expect(direction((await open({ type: 'wifi' })).field('Password'))).toBe('row');
    mockFontScale = 2.35;
    expect(direction((await open({ type: 'wifi' })).field('Password'))).toBe('column');
  });

  it('names the zone of event times that are not in the device’s time', async () => {
    const { root, field } = await open({ type: 'event' });
    const zones = () =>
      root.container
        .queryAll((i) => i.type === 'Text' && i.children[0] === 'London time')
        .map((i) => i.props['aria-hidden'] ?? i.props.accessibilityElementsHidden);
    const event = (time: (d: string) => string) =>
      `BEGIN:VEVENT\r\nSUMMARY:Dinner\r\nDTSTART${time('20261225T180000')}\r\nDTEND${time('20261225T213000')}\r\nEND:VEVENT`;
    await type(
      field('Payload'),
      event((d) => `;TZID=Europe/London:${d}`)
    );
    expect(zones()).toHaveLength(2);
    const labels = root.container.queryAll((i) => /^(Starts|Ends)$/.test(String(i.children[0])));
    expect(labels.map((i) => i.props.accessibilityLabel)).toEqual([
      'Starts, London time',
      'Ends, London time',
    ]);
    await type(
      field('Payload'),
      event((d) => `:${d}Z`)
    );
    expect(zones()).toHaveLength(0);
  });

  it('lets screen readers reach the field, not the row around it', async () => {
    const { field } = await open({ type: 'wifi' });
    let row: TestInstance | null = field('Name').parent;
    while (row && typeof row.props.onClick !== 'function') row = row.parent;
    expect(row?.props.accessible).toBe(false);
  });
});
