// The device is in Los Angeles (jest.config.js) unless a test names another zone.
import { newEditor, editorZoneLabels, eventFieldLabel, setField, setPayload } from './editor';
import { setDeviceClock } from './local-dates';
import { autoName } from './naming';
import { eventZoneLabels, parseVEvent, veventContent } from './parsers';
import { zoneLabel } from './time-zones';

const ics = (...lines: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join(
    '\r\n'
  );

/** Google Calendar's export of an event made in London. */
const LONDON = ics(
  'DTSTART;TZID=Europe/London:20261225T180000',
  'DTEND;TZID=Europe/London:20261225T213000',
  'UID:5k2v1q8m@google.com',
  'SUMMARY:Christmas dinner',
  'LOCATION:Rochelle Canteen\\, London'
);
/** An airline's: each end in its own airport's zone. */
const FLIGHT_HOME = ics(
  'UID:BA0269-20270104@ba.example',
  'SUMMARY:BA 269 LHR-LAX',
  'DTSTART;TZID=Europe/London:20270104T153000',
  'DTEND;TZID=America/Los_Angeles:20270104T185000'
);
/** Zoom and most QR generators write UTC. */
const ZOOM = ics(
  'UID:20261201T170000Z-88412345678@zoom.us',
  'SUMMARY:Launch call',
  'DTSTART:20261201T170000Z',
  'DTEND:20261201T173000Z'
);
/** Apple Calendar's all-day event: DTEND is the day after the last. */
const MARKET = ics(
  'UID:7C1E7E0B-9A8A-4B55-9E0F-1C1B2E5E0C11',
  'SUMMARY:Market weekend',
  'DTSTART;VALUE=DATE:20270306',
  'DTEND;VALUE=DATE:20270308'
);

const times = (zone: string, start: string, end = start) =>
  ics(`DTSTART;TZID=${zone}:${start}`, `DTEND;TZID=${zone}:${end}`);
const labels = (text: string, device?: string) => eventZoneLabels(parseVEvent(text)!.data, device);
const row = (text: string, key: string) => {
  const field = veventContent(text)!.fields.find((f) => f.key === key);
  return field && [field.value, ...(field.zone ? [field.zone] : [])];
};

afterEach(() => setDeviceClock(() => null));

describe('naming an event’s zone', () => {
  it('names it only when the device is somewhere else', () => {
    expect(labels(LONDON)).toEqual({ start: 'London time', end: 'London time' });
    expect(labels(LONDON, 'Europe/London')).toEqual({});
    expect(labels(LONDON, 'Asia/Tokyo')).toEqual({ start: 'London time', end: 'London time' });
  });

  it('goes by the clock, not the zone’s name', () => {
    expect(labels(times('America/Tijuana', '20270118T140000'))).toEqual({});
    expect(labels(times('US/Pacific', '20270118T140000'))).toEqual({});
    expect(labels(LONDON, 'Europe/Lisbon')).toEqual({});
  });

  it('follows daylight saving on the event’s own day', () => {
    // Phoenix has no daylight saving: Denver's time in winter, Los Angeles's in summer.
    const [winter, summer] = ['20270115T090000', '20270715T090000'].map((t) =>
      times('America/Phoenix', t)
    );
    const phoenix = { start: 'Phoenix time', end: 'Phoenix time' };
    expect(labels(winter!, 'America/Denver')).toEqual({});
    expect(labels(summer!, 'America/Denver')).toEqual(phoenix);
    expect(labels(winter!)).toEqual(phoenix);
    expect(labels(summer!)).toEqual({});
    // Within the weeks when only one side has changed its clocks: London is on GMT until 28 March.
    const march = times('Europe/London', '20270320T090000');
    expect(labels(march, 'Africa/Accra')).toEqual({});
    expect(labels(times('Europe/London', '20270329T090000'), 'Africa/Accra')).not.toEqual({});
  });

  it('names both ends when either is elsewhere', () => {
    expect(labels(FLIGHT_HOME)).toEqual({ start: 'London time', end: 'Los Angeles time' });
    const mixed = ics('DTSTART;TZID=Europe/London:20270104T153000', 'DTEND:20270104T170000Z');
    expect(labels(mixed)).toEqual({ start: 'London time', end: 'Los Angeles time' });
    // Into daylight saving overnight, from the same offset to another.
    const overnight = times('America/Phoenix', '20270313T220000', '20270314T080000');
    expect(labels(overnight, 'America/Denver').start).toBe('Phoenix time');
  });

  it('has nothing to name for UTC, floating and all-day times', () => {
    expect(labels(ZOOM)).toEqual({});
    expect(labels(times('Etc/UTC', '20261201T170000'))).toEqual({});
    expect(labels(ics('DTSTART:20261224T183000', 'DTEND:20261224T203000'))).toEqual({});
    expect(labels(MARKET)).toEqual({});
    expect(labels(ics('SUMMARY:Someday'))).toEqual({});
  });

  it('knows Outlook’s names, and gives one nobody knows as written', () => {
    expect(labels(times('Pacific Standard Time', '20270118T140000'))).toEqual({});
    expect(labels(times('GMT Standard Time', '20270118T140000')).start).toBe('London time');
    expect(labels(times('Customized Time Zone', '20270118T140000')).start).toBe(
      'Customized Time Zone'
    );
  });

  it('calls a zone by its city', () => {
    expect(zoneLabel('America/New_York')).toBe('New York time');
    expect(zoneLabel('America/Argentina/Buenos_Aires')).toBe('Buenos Aires time');
    expect(zoneLabel('Etc/GMT+8')).toBe('GMT-8');
    expect(zoneLabel('EST')).toBe('EST');
  });
});

describe('Detail and the Editor', () => {
  const editor = (text: string) => setPayload(newEditor('event'), text);

  it('show the same times, days and zones', () => {
    for (const text of [LONDON, FLIGHT_HOME, ZOOM, MARKET]) {
      const s = editor(text);
      const zones = editorZoneLabels(s);
      for (const key of ['start', 'end'] as const) {
        const zone = zones[key];
        const label = eventFieldLabel(String(s.fields[key]), s.fields.allDay === true);
        expect(row(text, key)).toEqual([label, ...(zone ? [zone] : [])]);
      }
    }
    expect(row(LONDON, 'start')).toEqual(['Dec 25, 2026, 6:00 PM', 'London time']);
    expect(row(FLIGHT_HOME, 'end')).toEqual(['Jan 4, 2027, 6:50 PM', 'Los Angeles time']);
    expect(row(ZOOM, 'start')).toEqual(['Dec 1, 2026, 9:00 AM']);
    expect(row(MARKET, 'end')).toEqual(['Mar 7, 2027']);
  });

  it('keep a time the device’s own clock skips', () => {
    // 2:30 on 14 March does not exist in Los Angeles.
    const tokyo = times('Asia/Tokyo', '20270314T023000');
    expect(row(tokyo, 'start')).toEqual(['Mar 14, 2027, 2:30 AM', 'Tokyo time']);
    expect(eventFieldLabel('2027-03-14 02:30', false)).toMatch(/2:30/);
  });

  it('keep up as the event is edited', () => {
    let s = editor(times('America/Phoenix', '20270115T090000', '20270115T100000'));
    expect(editorZoneLabels(s).start).toBe('Phoenix time');
    s = setField(s, 'start', '2027-07-15 09:00');
    expect(editorZoneLabels(s)).toEqual({});
    s = setField(editor(LONDON), 'allDay', true);
    expect(editorZoneLabels(s)).toEqual({});
    s = setField(s, 'allDay', false);
    expect(editorZoneLabels(s).start).toBe('London time');
    s = setField(s, 'end', '');
    expect(editorZoneLabels(s)).toEqual({ start: 'London time', end: undefined });
    expect(editorZoneLabels(newEditor('text'))).toEqual({});
  });

  it('write UTC back as UTC, however it was named', () => {
    const s = setField(editor(times('Etc/UTC', '20261201T170000')), 'start', '2026-12-02 09:00');
    expect(s.payload).toContain('DTSTART:20261202T170000Z');
  });
});

describe('the device’s clock', () => {
  it('writes 24-hour times when the device does, midnight as 00', () => {
    setDeviceClock(() => true);
    expect(row(LONDON, 'start')?.[0]).toBe('Dec 25, 2026, 18:00');
    expect(eventFieldLabel('2026-12-25 00:05', false)).toBe('Dec 25, 2026, 00:05');
    setDeviceClock(() => false);
    expect(row(LONDON, 'start')?.[0]).toBe('Dec 25, 2026, 6:00 PM');
    expect(eventFieldLabel('2026-12-25', true)).toBe('Dec 25, 2026');
  });

  it('names an event that has only a time by it', () => {
    const text = times('Europe/London', '20261225T180000');
    expect(autoName(veventContent(text)!, text)).toBe('Dec 25, 2026, 6:00 PM London time');
  });
});
