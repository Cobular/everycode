import { calendarEventInput, eventFromText, icsFile, recurrenceRule } from '../calendarEvent';
import { eventInstant } from '@/core';

const WORKSHOP = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Hollow Oak//Events//EN',
  'BEGIN:VEVENT',
  'UID:20261205-workshop@hollowoak.example',
  'SUMMARY:Sourdough workshop',
  'DTSTART;TZID=Europe/London:20261205T100000',
  'DTEND;TZID=Europe/London:20261205T130000',
  'LOCATION:Hollow Oak Bakery\\, 1 Market St',
  'DESCRIPTION:Bring an apron.\\nStarter provided.',
  'URL:https://hollowoak.example/workshop',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('calendarEventInput', () => {
  it('maps a TZID event to exact instants and keeps the zone', () => {
    expect(calendarEventInput(eventFromText(WORKSHOP)!, 'ios')).toEqual({
      title: 'Sourdough workshop',
      location: 'Hollow Oak Bakery, 1 Market St',
      notes: 'Bring an apron.\nStarter provided.',
      url: 'https://hollowoak.example/workshop',
      startDate: new Date('2026-12-05T10:00:00Z'),
      endDate: new Date('2026-12-05T13:00:00Z'),
      allDay: false,
      timeZone: 'Europe/London',
    });
  });

  it('puts the link in the notes on Android', () => {
    expect(calendarEventInput(eventFromText(WORKSHOP)!, 'android')).toMatchObject({
      notes: 'Bring an apron.\nStarter provided.\n\nhttps://hollowoak.example/workshop',
    });
    expect(calendarEventInput(eventFromText(WORKSHOP)!, 'android').url).toBeUndefined();
  });

  it('maps a bare UTC VEVENT, as QR generators write it, with a one-hour default end', () => {
    const text = [
      'BEGIN:VEVENT',
      'SUMMARY:Team standup',
      'DTSTART:20261201T170000Z',
      'END:VEVENT',
    ].join('\n');
    expect(calendarEventInput(eventFromText(text)!, 'ios')).toEqual({
      title: 'Team standup',
      startDate: new Date('2026-12-01T17:00:00Z'),
      endDate: new Date('2026-12-01T18:00:00Z'),
      allDay: false,
    });
  });

  it('converts across a DST change in the event zone', () => {
    // 29 Mar 2026: New York is on EDT (UTC-4) since 8 Mar.
    expect(
      eventInstant({
        year: 2026,
        month: 3,
        day: 29,
        hour: 9,
        minute: 30,
        second: 0,
        zone: 'America/New_York',
        allDay: false,
      })
    ).toEqual(new Date('2026-03-29T13:30:00Z'));
    expect(
      eventInstant({
        year: 2026,
        month: 1,
        day: 15,
        hour: 9,
        minute: 30,
        zone: 'America/New_York',
        allDay: false,
      })
    ).toEqual(new Date('2026-01-15T14:30:00Z'));
  });

  it('reads the zone names Outlook writes', () => {
    const text = [
      'BEGIN:VEVENT',
      'SUMMARY:Budget review',
      'DTSTART;TZID=W. Europe Standard Time:20270118T140000',
      'DTEND;TZID=W. Europe Standard Time:20270118T150000',
      'END:VEVENT',
    ].join('\r\n');
    expect(calendarEventInput(eventFromText(text)!, 'ios')).toMatchObject({
      startDate: new Date('2027-01-18T13:00:00Z'),
      endDate: new Date('2027-01-18T14:00:00Z'),
      timeZone: 'Europe/Berlin',
    });
  });

  it('treats floating times and unknown TZIDs as device-local', () => {
    const text = [
      'BEGIN:VEVENT',
      'SUMMARY:Dinner',
      'DTSTART;TZID=Customized Time Zone:20261224T183000',
      'DTEND:20261224T203000',
      'END:VEVENT',
    ].join('\r\n');
    const input = calendarEventInput(eventFromText(text)!, 'ios');
    expect(input.startDate).toEqual(new Date(2026, 11, 24, 18, 30));
    expect(input.endDate).toEqual(new Date(2026, 11, 24, 20, 30));
    expect(input.timeZone).toBeUndefined();
  });

  it('maps all-day events, turning the exclusive DTEND into the last day', () => {
    const oneDay = [
      'BEGIN:VEVENT',
      'SUMMARY:Bank holiday',
      'DTSTART;VALUE=DATE:20261225',
      'DTEND;VALUE=DATE:20261226',
      'END:VEVENT',
    ].join('\r\n');
    expect(calendarEventInput(eventFromText(oneDay)!, 'ios')).toEqual({
      title: 'Bank holiday',
      startDate: new Date(2026, 11, 25),
      endDate: new Date(2026, 11, 25),
      allDay: true,
    });
    const festival = [
      'BEGIN:VEVENT',
      'SUMMARY:Bread festival',
      'DTSTART;VALUE=DATE:20270605',
      'DTEND;VALUE=DATE:20270608',
      'END:VEVENT',
    ].join('\r\n');
    expect(calendarEventInput(eventFromText(festival)!, 'ios').endDate).toEqual(
      new Date(2027, 5, 7)
    );
  });

  it('carries simple repeat rules', () => {
    const text = [
      'BEGIN:VEVENT',
      'SUMMARY:Book club',
      'DTSTART:20261203T190000Z',
      'DTEND:20261203T203000Z',
      'RRULE:FREQ=MONTHLY;INTERVAL=2;COUNT=6',
      'END:VEVENT',
    ].join('\r\n');
    expect(calendarEventInput(eventFromText(text)!, 'ios').recurrenceRule).toEqual({
      frequency: 'monthly',
      interval: 2,
      occurrence: 6,
    });
  });
});

describe('recurrenceRule', () => {
  it('reads FREQ, INTERVAL, COUNT and UNTIL', () => {
    expect(recurrenceRule('FREQ=WEEKLY;UNTIL=20270101T000000Z')).toEqual({
      frequency: 'weekly',
      endDate: new Date('2027-01-01T00:00:00Z'),
    });
    expect(recurrenceRule('FREQ=YEARLY')).toEqual({ frequency: 'yearly' });
  });

  it('leaves out rules it would get wrong', () => {
    expect(recurrenceRule('FREQ=WEEKLY;BYDAY=MO,WE,FR')).toBeNull();
    expect(recurrenceRule('FREQ=HOURLY')).toBeNull();
    expect(recurrenceRule('')).toBeNull();
  });
});

describe('icsFile', () => {
  it('keeps a VCALENDAR as scanned', () => {
    expect(icsFile(WORKSHOP)).toEqual({ name: 'Sourdough workshop.ics', contents: WORKSHOP });
  });

  it('wraps a bare VEVENT in a VCALENDAR with CRLF lines', () => {
    const text = 'BEGIN:VEVENT\nSUMMARY:Team standup\nDTSTART:20261201T170000Z\nEND:VEVENT';
    expect(icsFile(text)).toEqual({
      name: 'Team standup.ics',
      contents: [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Everycode//Everycode//EN',
        'BEGIN:VEVENT',
        'SUMMARY:Team standup',
        'DTSTART:20261201T170000Z',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    });
    expect(icsFile('BEGIN:VCARD\nEND:VCARD')).toBeNull();
  });
});
