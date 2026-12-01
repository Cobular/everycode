import { secondaryLine } from './secondary-line';

describe('secondaryLine', () => {
  it('joins format and type', () => {
    expect(secondaryLine('QR Code', 'Wi-Fi')).toBe('QR Code · Wi-Fi');
  });

  it('appends qualifiers', () => {
    expect(secondaryLine('Code 128', 'Text', 'created')).toBe('Code 128 · Text · created');
  });

  it('drops empty parts', () => {
    expect(secondaryLine('EAN-13', '', ' ')).toBe('EAN-13');
  });
});
