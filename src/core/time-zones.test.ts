import { standardZone } from './time-zones';

it('gives a TZID the name calendars know', () => {
  expect(standardZone('Pacific Standard Time')).toBe('America/Los_Angeles');
  expect(standardZone('W. Europe Standard Time')).toBe('Europe/Berlin');
  expect(standardZone('/mozilla.org/20050126_1/Europe/Berlin')).toBe('Europe/Berlin');
  expect(standardZone('/freeassociation.sourceforge.net/America/Indiana/Knox')).toBe(
    'America/Indiana/Knox'
  );
  expect(standardZone('Etc/UTC')).toBe('UTC');
});

it('leaves IANA and custom names alone', () => {
  for (const zone of ['Europe/London', 'Customized Time Zone', 'constructor']) {
    expect(standardZone(zone)).toBe(zone);
  }
});

it('only names zones the platform has', () => {
  for (const zone of ['Easter Island', 'Nepal', 'Newfoundland', 'FLE', 'Greenland', 'Fiji']) {
    const timeZone = standardZone(`${zone} Standard Time`);
    expect(() => new Intl.DateTimeFormat('en', { timeZone })).not.toThrow();
  }
});
