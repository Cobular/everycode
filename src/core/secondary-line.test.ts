import { secondaryLine, typeName } from './secondary-line';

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

describe('typeName', () => {
  it('leaves bare product numbers to their format', () => {
    expect(typeName('gs1', '4006381333931')).toBe(''); // EAN-13
    expect(typeName('gs1', '036000291452')).toBe(''); // UPC-A
    expect(typeName('gs1', '96385074')).toBe(''); // EAN-8
    expect(secondaryLine('EAN-13', typeName('gs1', '4006381333931'))).toBe('EAN-13');
  });

  it('names GS1 data that carries Application Identifiers', () => {
    expect(typeName('gs1', '(01)09521234543213(17)261231(10)ABC123')).toBe('GS1');
    expect(typeName('gs1', '010952123454321317261231\x1d10ABC123')).toBe('GS1');
  });

  it('names every other type', () => {
    expect(typeName('isbn', '9780141036144')).toBe('Book');
    expect(typeName('wifi', 'WIFI:S:Home;T:WPA;P:hunter22;;')).toBe('Wi-Fi');
  });
});
