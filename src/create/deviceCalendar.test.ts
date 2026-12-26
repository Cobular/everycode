import type * as DeviceCalendar from './deviceCalendar';

const mockExpo = {
  getCalendarPermissions: jest.fn(),
  requestCalendarPermissions: jest.fn(),
  getCalendars: jest.fn(),
  listEvents: jest.fn(),
};
jest.mock('expo-calendar', () => ({ EntityTypes: { EVENT: 'event' }, ...mockExpo }));
const mockAndroid = { check: jest.fn(), request: jest.fn() };
let mockOS = 'android';
jest.mock('react-native', () => ({
  Platform: { OS: mockOS },
  PermissionsAndroid: {
    ...mockAndroid,
    RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  },
}));

function load(os: 'android' | 'ios'): typeof DeviceCalendar {
  mockOS = os;
  jest.resetModules();
  return jest.requireActual('./deviceCalendar');
}

beforeEach(() =>
  [...Object.values(mockExpo), ...Object.values(mockAndroid)].forEach((fn) => fn.mockReset())
);

describe('calendar access', () => {
  it('on Android asks to read and never to write', async () => {
    const { calendarAccess, requestCalendarAccess } = load('android');
    mockAndroid.check.mockResolvedValue(false);
    expect(await calendarAccess.status()).toBe('ask');
    expect(mockAndroid.request).not.toHaveBeenCalled();
    mockAndroid.request.mockResolvedValueOnce('denied');
    expect(await requestCalendarAccess()).toBe(false);
    // It can ask once more.
    expect(await calendarAccess.status()).toBe('ask');
    mockAndroid.request.mockResolvedValueOnce('never_ask_again');
    expect(await requestCalendarAccess()).toBe(false);
    expect(await calendarAccess.status()).toBe('off');
    mockAndroid.check.mockResolvedValue(true);
    expect(await calendarAccess.status()).toBe('granted');
    expect(mockAndroid.request.mock.calls).toEqual([
      ['android.permission.READ_CALENDAR'],
      ['android.permission.READ_CALENDAR'],
    ]);
    // These two ask for writing as well.
    expect(mockExpo.requestCalendarPermissions).not.toHaveBeenCalled();
    expect(mockExpo.getCalendarPermissions).not.toHaveBeenCalled();
  });

  it('on iOS asks for full access, once', async () => {
    const { calendarAccess, requestCalendarAccess } = load('ios');
    mockExpo.getCalendarPermissions.mockResolvedValueOnce({ granted: false, canAskAgain: true });
    expect(await calendarAccess.status()).toBe('ask');
    mockExpo.requestCalendarPermissions.mockResolvedValueOnce({ granted: true });
    expect(await requestCalendarAccess()).toBe(true);
    // No "write only".
    expect(mockExpo.requestCalendarPermissions).toHaveBeenCalledWith();
    mockExpo.getCalendarPermissions.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    expect(await calendarAccess.status()).toBe('off');
  });
});

it('gives each event its calendar’s colour and leaves out cancelled ones', async () => {
  const { deviceEvents } = load('android');
  mockExpo.getCalendars.mockResolvedValue([{ id: '3', title: 'Work', color: '#0B8043' }]);
  const event = {
    calendarId: '3',
    title: 'Review',
    startDate: '2026-12-28T18:00:00.000Z',
    endDate: '2026-12-28T19:00:00.000Z',
    allDay: false,
    timeZone: 'America/Los_Angeles',
    status: 'confirmed',
  };
  mockExpo.listEvents.mockResolvedValue([event, { ...event, status: 'canceled' }]);
  const now = new Date('2026-12-25T18:00:00Z');
  expect(await deviceEvents(now)).toEqual([
    expect.objectContaining({ title: 'Review', calendar: 'Work', color: '#0B8043' }),
  ]);
  const [ids, from, to] = mockExpo.listEvents.mock.calls[0];
  expect(ids).toEqual(['3']);
  expect((to - from) / 86_400_000).toBeCloseTo(396, 0);
  mockExpo.getCalendars.mockResolvedValue([]);
  expect(await deviceEvents(now)).toEqual([]);
});
