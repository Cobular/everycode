import { dateToField, fieldToDate, fromPickerDay, toPickerDay } from './date-fields';

const NOW = new Date(2026, 11, 13);

describe('fieldToDate', () => {
  it('reads an event time as local time', () => {
    const date = fieldToDate('datetime', '2026-12-18T14:00', NOW);
    expect(date).toEqual(new Date(2026, 11, 18, 14, 0));
  });

  it('reads an all-day event date, and the space-separated form people type', () => {
    expect(fieldToDate('datetime', '2026-12-18', NOW)).toEqual(new Date(2026, 11, 18, 9, 0));
    expect(fieldToDate('datetime', '2026-12-18 07:30', NOW)).toEqual(new Date(2026, 11, 18, 7, 30));
  });

  it('reads a GS1 expiry date (AI 17) in the century nearest today', () => {
    expect(fieldToDate('yymmdd', '271231', NOW)).toEqual(new Date(2027, 11, 31));
    expect(fieldToDate('yymmdd', '990101', NOW)).toEqual(new Date(1999, 0, 1));
  });

  it('takes GS1 day 00 as the last day of the month', () => {
    expect(fieldToDate('yymmdd', '280200', NOW)).toEqual(new Date(2028, 1, 29));
  });

  it('is null for empty text and for dates that do not exist', () => {
    expect(fieldToDate('datetime', '', NOW)).toBeNull();
    expect(fieldToDate('datetime', '2026-02-30', NOW)).toBeNull();
    expect(fieldToDate('datetime', '2026-12-18T25:00', NOW)).toBeNull();
    expect(fieldToDate('yymmdd', '261340', NOW)).toBeNull();
    expect(fieldToDate('yymmdd', '2612', NOW)).toBeNull();
  });
});

describe('dateToField', () => {
  it('writes an event time, with or without the time of day', () => {
    const date = new Date(2026, 11, 18, 14, 5);
    expect(dateToField('datetime', date)).toBe('2026-12-18T14:05');
    expect(dateToField('datetime', date, false)).toBe('2026-12-18');
  });

  it('writes a GS1 date as YYMMDD', () => {
    expect(dateToField('yymmdd', new Date(2027, 0, 9))).toBe('270109');
  });

  it('round-trips what it reads', () => {
    for (const text of ['2026-12-18T14:00', '2031-01-02T00:59']) {
      expect(dateToField('datetime', fieldToDate('datetime', text, NOW)!)).toBe(text);
    }
    expect(dateToField('yymmdd', fieldToDate('yymmdd', '271231', NOW)!)).toBe('271231');
  });
});

describe("Material's picker days", () => {
  it('keeps the local day and time of day, late in the evening too', () => {
    const date = new Date(2026, 11, 31, 23, 45);
    expect(toPickerDay(date).toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(fromPickerDay(toPickerDay(date), date)).toEqual(date);
  });
});
