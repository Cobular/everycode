import { titleCase } from './titleCase';

describe('titleCase', () => {
  it('capitalises the section headers the app uses', () => {
    expect(titleCase('Scan history')).toBe('Scan History');
    expect(titleCase('Start with a data type')).toBe('Start with a Data Type');
    expect(titleCase('Start with a format')).toBe('Start with a Format');
    expect(titleCase('Made recently')).toBe('Made Recently');
    expect(titleCase('Formats to look for')).toBe('Formats to Look For');
    expect(titleCase('This week')).toBe('This Week');
  });

  it('keeps counts, separators and words that already have capitals', () => {
    expect(titleCase('Text · 101 characters')).toBe('Text · 101 Characters');
    expect(titleCase('Bytes · 101')).toBe('Bytes · 101');
    expect(titleCase('Wi-Fi')).toBe('Wi-Fi');
    expect(titleCase('GS1 data')).toBe('GS1 Data');
    expect(titleCase('Retail & books')).toBe('Retail & Books');
    expect(titleCase('Pharma & health')).toBe('Pharma & Health');
  });

  it('capitalises minor words at the start and end, and each part of a hyphenated word', () => {
    expect(titleCase('on the go')).toBe('On the Go');
    expect(titleCase('time-lapse')).toBe('Time-Lapse');
    expect(titleCase('November 2026')).toBe('November 2026');
  });
});
