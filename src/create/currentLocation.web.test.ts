import { currentLocation, locationAccess } from './currentLocation.web';

const getCurrentPosition = jest.fn();
const query = jest.fn();
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

beforeEach(() => {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { geolocation: { getCurrentPosition }, permissions: { query } },
  });
});
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
  jest.resetAllMocks();
});

const fail = (code: number) =>
  getCurrentPosition.mockImplementation((_, reject: (e: unknown) => void) => reject({ code }));

describe('the browser’s position', () => {
  it('is a fresh one, not one the browser remembers', async () => {
    getCurrentPosition.mockImplementation((resolve: (p: unknown) => void) =>
      resolve({ coords: { latitude: 51.500729, longitude: -0.124625, altitude: null } })
    );
    expect(await currentLocation()).toEqual({ latitude: 51.500729, longitude: -0.124625 });
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ maximumAge: 0 });
  });

  it('is denied when blocked, but not when the question was only closed', async () => {
    fail(1);
    query.mockResolvedValue({ state: 'denied' });
    expect(await currentLocation()).toBe('denied');
    query.mockResolvedValue({ state: 'prompt' });
    expect(await currentLocation()).toBeNull();
  });

  it('rejects when it cannot be found', async () => {
    fail(2);
    await expect(currentLocation()).rejects.toEqual({ code: 2 });
  });

  it('reads the status without asking', async () => {
    query.mockResolvedValue({ state: 'denied' });
    expect(await locationAccess.status()).toBe('off');
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});
