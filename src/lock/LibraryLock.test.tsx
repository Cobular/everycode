import { act } from 'react';
import { AppState, Text } from 'react-native';
import { createRoot } from 'test-renderer';

import { deliver, received } from '@/share/arrivals';

import { LibraryLock, LibraryLockProvider } from './LibraryLock';

let mockFocused = true;
const mockAuthenticate = jest.fn(async () => ({ success: true }));
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0 },
  hasHardwareAsync: async () => true,
  getEnrolledLevelAsync: async () => 1,
  authenticateAsync: () => mockAuthenticate(),
}));
jest.mock('@/settings/SettingsProvider', () => {
  const value = { settings: { lockLibrary: true }, update: jest.fn() };
  return { useSettings: () => value };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/ui/Button', () => ({ Button: () => null }));
jest.mock('@/ui/Icon', () => ({ Icon: () => null }));

const appState = new Set<(state: string) => void>();
const root = { current: createRoot() };
const render = () =>
  act(async () => {
    root.current.render(
      <LibraryLockProvider>
        <LibraryLock>
          <Text>Codes</Text>
        </LibraryLock>
      </LibraryLockProvider>
    );
    await jest.advanceTimersByTimeAsync(0);
  });
const wait = () => act(async () => jest.advanceTimersByTimeAsync(500));
const go = (state: string) => act(async () => appState.forEach((l) => l(state)));
const shown = () =>
  root.current.container.queryAll((i) => i.type === 'Text').map((i) => i.children[0]);

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = true;
  mockAuthenticate.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: () => void) => {
    appState.add(l);
    return { remove: () => appState.delete(l) };
  }) as never);
  root.current = createRoot();
});
afterEach(async () => {
  await act(async () => root.current.unmount());
  received();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('asks when the library is in front, and shows it', async () => {
  await render();
  expect(shown()).toEqual(['Library locked']);
  await wait();
  expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  expect(shown()).toEqual(['Codes']);
});

it('does not ask from behind another screen', async () => {
  mockFocused = false;
  await render();
  await wait();
  expect(mockAuthenticate).not.toHaveBeenCalled();
  expect(shown()).toEqual(['Library locked']);
  mockFocused = true;
  await render();
  await wait();
  expect(mockAuthenticate).toHaveBeenCalledTimes(1);
});

it('locks in the background and asks on the way back, unless something was shared', async () => {
  await render();
  await wait();
  await go('background');
  await wait();
  expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  expect(shown()).toEqual(['Library locked']);
  await act(async () => deliver(new Promise(() => {})));
  await go('active');
  await wait();
  expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  await act(async () => received());
  await wait();
  expect(mockAuthenticate).toHaveBeenCalledTimes(2);
});
