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

describe('reading the calendars', () => {
  const now = new Date('2026-12-25T18:00:00Z');
  const event = {
    id: '7',
    calendarId: '3',
    title: 'Review',
    startDate: '2026-12-28T18:00:00.000Z',
    endDate: '2026-12-28T19:00:00.000Z',
    allDay: false,
    timeZone: 'America/Los_Angeles',
    status: 'confirmed',
  };
  const titles = (show: jest.Mock) =>
    show.mock.calls.map(([events]) => (events as { title: string }[]).map((e) => e.title));

  beforeEach(() =>
    mockExpo.getCalendars.mockResolvedValue([{ id: '3', title: 'Work', color: '#0B8043' }])
  );

  it('shows the coming month first, and each event once', async () => {
    const { readDeviceEvents } = load('android');
    const trip = { ...event, id: '8', title: 'Trip', startDate: '2026-12-20T18:00:00.000Z' };
    const weekly = { ...event, startDate: '2027-02-01T18:00:00.000Z' };
    mockExpo.listEvents
      .mockResolvedValueOnce([trip, event, { ...event, id: '9', status: 'canceled' }])
      .mockResolvedValueOnce([trip])
      .mockResolvedValueOnce([weekly]);
    const show = jest.fn();
    await readDeviceEvents(now, new AbortController().signal, show);
    expect(titles(show)).toEqual([
      ['Trip', 'Review'],
      ['Trip', 'Review'],
      ['Trip', 'Review', 'Review'],
    ]);
    expect(show.mock.calls[0][0][1]).toMatchObject({ calendar: 'Work', color: '#0B8043' });
    expect(mockExpo.listEvents.mock.calls.every(([ids]) => ids[0] === '3')).toBe(true);
  });

  it('stops once the sheet has closed', async () => {
    const { readDeviceEvents } = load('android');
    const reading = new AbortController();
    mockExpo.listEvents.mockImplementation(async () => {
      reading.abort();
      return [event];
    });
    const show = jest.fn();
    await readDeviceEvents(now, reading.signal, show);
    expect(show).not.toHaveBeenCalled();
    expect(mockExpo.listEvents).toHaveBeenCalledTimes(1);
  });

  it('reads nothing when there are no calendars', async () => {
    const { readDeviceEvents } = load('ios');
    mockExpo.getCalendars.mockResolvedValue([]);
    await readDeviceEvents(now, new AbortController().signal, jest.fn());
    expect(mockExpo.listEvents).not.toHaveBeenCalled();
  });
});
