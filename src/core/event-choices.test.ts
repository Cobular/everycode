// The device is in Los Angeles (jest.config.js).
import { newEditor, setField } from './editor';
import {
  deviceEventChoice,
  deviceEventData,
  eventChoiceTime,
  eventRanges,
  eventSections,
  fileEventChoices,
  matchesEvent,
  type DeviceEvent,
  type DevicePlatform,
} from './event-choices';
import { importPayload } from './import';
import { setDeviceClock } from './local-dates';

const NOW = new Date('2026-12-25T10:00:00-08:00');
const plain = (s: string) => s.replace(/\u202f/g, ' ');

/** As expo-calendar gives them: Android from CalendarContract.Instances, iOS from EventKit. */
const DINNER: DeviceEvent = {
  title: 'Christmas dinner',
  startDate: '2026-12-25T18:00:00.000Z',
  endDate: '2026-12-25T21:30:00.000Z',
  allDay: false,
  timeZone: 'Europe/London',
  endTimeZone: null,
  location: 'Rochelle Canteen, 16 Playground Gardens, London',
  notes: 'Bring crackers; table for 6',
};
const MARKET: DeviceEvent = {
  title: 'Market weekend',
  startDate: '2027-03-06T00:00:00.000Z',
  endDate: '2027-03-08T00:00:00.000Z',
  allDay: true,
  timeZone: 'UTC',
};
const MARKET_IOS: DeviceEvent = {
  ...MARKET,
  startDate: '2027-03-06T08:00:00.000Z',
  endDate: '2027-03-08T07:59:59.000Z',
  timeZone: null,
};

const fill = (e: DeviceEvent, platform: DevicePlatform = 'android') =>
  importPayload(newEditor('event'), choice(e, platform).text());
const choice = (e: DeviceEvent, platform: DevicePlatform = 'android', key = e.title ?? '') =>
  deviceEventChoice(e, platform, { key });
const timed = (title: string, start: string, end = start) =>
  choice({ title, startDate: start, endDate: end, allDay: false });

afterEach(() => setDeviceClock(() => null));

describe('an event from the device', () => {
  it('fills the Editor in the event’s own zone', () => {
    const s = fill(DINNER);
    expect(s.fields).toMatchObject({
      summary: 'Christmas dinner',
      start: '2026-12-25 18:00',
      end: '2026-12-25 21:30',
      allDay: false,
      location: 'Rochelle Canteen, 16 Playground Gardens, London',
      description: 'Bring crackers; table for 6',
    });
    expect(s.payload).toBe(
      [
        'BEGIN:VEVENT',
        'SUMMARY:Christmas dinner',
        'DTSTART;TZID=Europe/London:20261225T180000',
        'DTEND;TZID=Europe/London:20261225T213000',
        'LOCATION:Rochelle Canteen\\, 16 Playground Gardens\\, London',
        'DESCRIPTION:Bring crackers\\; table for 6',
        'END:VEVENT',
      ].join('\r\n')
    );
    // Changing one field keeps the zone.
    expect(setField(s, 'summary', 'Dinner').payload).toContain('DTSTART;TZID=Europe/London:');
  });

  it('keeps each end of a flight in its own zone', () => {
    const { start, end } = deviceEventData(
      {
        title: 'BA 269 LHR-LAX',
        startDate: '2027-01-04T15:30:00.000Z',
        endDate: '2027-01-05T02:50:00.000Z',
        allDay: false,
        timeZone: 'Europe/London',
        endTimeZone: 'America/Los_Angeles',
      },
      'android'
    );
    expect(start).toMatchObject({ hour: 15, minute: 30, zone: 'Europe/London' });
    expect(end).toMatchObject({ day: 4, hour: 18, minute: 50, zone: 'America/Los_Angeles' });
  });

  it('writes the exact moment when iOS gives only a zone’s short name', () => {
    // "EST" is New York's in winter, and in summer too as iOS gives it.
    for (const timeZone of ['PST', 'GMT+1', 'EST', 'GMT', '', null]) {
      const s = fill({ ...DINNER, timeZone }, 'ios');
      expect(s.payload).toContain('DTSTART:20261225T180000Z');
      expect(s.fields).toMatchObject({ start: '2026-12-25 10:00', end: '2026-12-25 13:30' });
    }
  });

  it('gives an all-day event the same days on both platforms', () => {
    for (const s of [fill(MARKET), fill(MARKET_IOS, 'ios')]) {
      expect(s.fields).toMatchObject({ allDay: true, start: '2027-03-06', end: '2027-03-07' });
      expect(s.payload).toContain('DTSTART;VALUE=DATE:20270306\r\nDTEND;VALUE=DATE:20270308');
    }
    const oneDay = { ...MARKET_IOS, endDate: '2027-03-07T07:59:59.000Z' };
    expect(fill(oneDay, 'ios').fields).toMatchObject({ start: '2027-03-06', end: '2027-03-06' });
    // A day with a clock change, and an end no later than the start.
    const spring = {
      ...MARKET_IOS,
      startDate: '2027-03-14T08:00:00.000Z',
      endDate: '2027-03-15T06:59:59.000Z',
    };
    expect(fill(spring, 'ios').fields).toMatchObject({ start: '2027-03-14', end: '2027-03-14' });
    const empty = { ...MARKET, endDate: MARKET.startDate };
    expect(fill(empty).fields).toMatchObject({ start: '2027-03-06', end: '2027-03-06' });
  });

  it('fills the occurrence chosen, without its repeat rule or the people in it', () => {
    const standup = {
      ...DINNER,
      title: 'Standup',
      startDate: '2027-01-11T17:00:00.000Z',
      endDate: '2027-01-11T17:15:00.000Z',
      timeZone: 'America/Los_Angeles',
      recurrenceRule: { frequency: 'weekly' },
      organizerEmail: 'sam@example.com',
    };
    const { payload } = fill(standup);
    expect(payload).toContain('DTSTART;TZID=America/Los_Angeles:20270111T090000');
    expect(payload).not.toMatch(/RRULE|ORGANIZER|sam@/);
  });

  it('keeps iOS’s link, escaped again and on one line', () => {
    const url = 'https://example.com/r?q=Ferry Building\nDTSTART:19700101';
    const { payload } = fill({ ...DINNER, url }, 'ios');
    expect(payload).toContain(
      'URL:https://example.com/r?q=Ferry%20Building%0ADTSTART:19700101\r\nEND:VEVENT'
    );
  });

  it('reads Google’s HTML notes as text, and leaves other notes alone', () => {
    const notes = (n: string) => fill({ ...DINNER, notes: n }).fields.description;
    expect(
      notes(
        '<p>Menu &amp; wine</p><ul><li>Goose</li><li>Nut roast</li></ul>See <a href="x">this</a>'
      )
    ).toBe('Menu & wine\nGoose\nNut roast\nSee this');
    const teams = 'Join: <https://teams.example.com/l/meetup> or <b@example.com>, 3 < 4 &amp; 5';
    expect(notes(teams)).toBe(teams);
  });

  it('can have nothing but a time', () => {
    const s = fill({ ...DINNER, title: null, location: null, notes: null });
    expect(s.fields).toMatchObject({ summary: '', start: '2026-12-25 18:00' });
  });
});

describe('events in a file', () => {
  /** An airline's confirmation: both flights in one file. */
  const FLIGHTS = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/London',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    'SUMMARY:BA 269 LHR-LAX',
    'DTSTART;TZID=Europe/London:20270104T153000',
    'DTEND;TZID=America/Los_Angeles:20270104T185000',
    'BEGIN:VALARM',
    'DESCRIPTION:Leave now',
    'END:VALARM',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:BA 268 LAX-LHR',
    'DTSTART;TZID=America/Los_Angeles:20261227T210000',
    'DTEND;TZID=Europe/London:20261228T151500',
    'LOCATION:Los Angeles\\nTom Bradley',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  it('lists every event by its start', () => {
    const choices = fileEventChoices(FLIGHTS);
    expect(choices.map((c) => [c.title, c.location])).toEqual([
      ['BA 268 LAX-LHR', 'Los Angeles, Tom Bradley'],
      ['BA 269 LHR-LAX', ''],
    ]);
    const s = importPayload(newEditor('event'), choices[1].text());
    expect(s.payload).toContain('DTEND;TZID=America/Los_Angeles:20270104T185000');
    expect(s.payload).not.toContain('Leave now');
    expect(eventSections(choices, 'all', NOW).map((x) => x.title)).toEqual([
      'Sunday, December 27',
      'Monday, January 4, 2027',
    ]);
  });

  it('reads a file cut short, and finds nothing in any other', () => {
    const cut = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Gig\nDTSTART;VALUE=DATE:20270109';
    const [gig, ...rest] = fileEventChoices(cut);
    expect(rest).toEqual([]);
    expect([gig.title, eventChoiceTime(gig)]).toEqual(['Gig', 'All day']);
    expect(fileEventChoices('BEGIN:VCARD\nFN:Jo\nEND:VCARD')).toEqual([]);
    expect(fileEventChoices('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR')).toEqual([]);
    expect(fileEventChoices('')).toEqual([]);
  });
});

describe('the list', () => {
  const choices = [
    timed('Breakfast', '2026-12-25T16:00:00Z', '2026-12-25T17:00:00Z'),
    timed('Party', '2026-12-25T04:00:00Z', '2026-12-25T10:00:00Z'),
    timed('Boxing Day walk', '2026-12-26T19:00:00Z'),
    timed('Haircut', '2026-12-22T19:00:00Z', '2026-12-22T19:30:00Z'),
    timed('Carols', '2026-12-25T03:00:00Z', '2026-12-25T05:00:00Z'),
    timed('Dentist', '2027-01-11T17:00:00Z', '2027-01-11T18:00:00Z'),
    choice({ ...MARKET, title: 'Leave', startDate: '2026-12-21', endDate: '2026-12-29' }),
    choice({ ...MARKET, title: 'Fast', startDate: '2026-12-24', endDate: '2026-12-25' }),
  ];
  const rows = (show: 'upcoming' | 'past') =>
    eventSections(choices, show, NOW).map((s) => [s.title, ...s.data.map((c) => c.title)]);

  it('starts today, with what is still on', () => {
    expect(rows('upcoming')).toEqual([
      ['Today', 'Leave', 'Party', 'Breakfast'],
      ['Tomorrow', 'Boxing Day walk'],
      ['Monday, January 11, 2027', 'Dentist'],
    ]);
  });

  it('has the past latest day first', () => {
    expect(rows('past')).toEqual([
      ['Yesterday', 'Fast', 'Carols'],
      ['Tuesday, December 22', 'Haircut'],
    ]);
  });

  it('covers 30 days back to a year ahead, the coming month first', () => {
    const [today, month] = [new Date(2026, 11, 25), new Date(2027, 0, 25)];
    expect(eventRanges(NOW)).toEqual([
      { from: today, to: month },
      { from: new Date(2026, 10, 25), to: today },
      { from: month, to: new Date(2027, 11, 26) },
    ]);
  });

  it('says when, on the device’s clock', () => {
    const time = (title: string) => plain(eventChoiceTime(choices.find((c) => c.title === title)!));
    expect(time('Breakfast')).toBe('8:00 AM – 9:00 AM');
    expect(time('Party')).toBe('8:00 PM – 2:00 AM');
    expect(time('Boxing Day walk')).toBe('11:00 AM');
    expect(time('Fast')).toBe('All day');
    expect(time('Leave')).toBe('Dec 21, 2026 – Dec 28, 2026');
    setDeviceClock(() => true);
    expect(time('Breakfast')).toBe('08:00 – 09:00');
    const trek = timed('Trek', '2027-01-01T17:00:00Z', '2027-01-03T01:00:00Z');
    expect(eventChoiceTime(trek)).toBe('Jan 1, 2027, 09:00 – Jan 2, 2027, 17:00');
  });

  it('searches titles, places and calendars', () => {
    const dinner = deviceEventChoice(DINNER, 'android', { key: '1', calendar: 'Family' });
    expect(['christmas', ' CANTEEN ', 'fam', ''].every((q) => matchesEvent(dinner, q))).toBe(true);
    expect(matchesEvent(dinner, 'crackers')).toBe(false);
  });
});
