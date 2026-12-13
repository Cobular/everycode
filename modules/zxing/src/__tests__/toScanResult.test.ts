import { resolveOptions, toScanResult, type RawBarcode } from '../toScanResult';

// Captured from the zxing-cpp 3.2.0 shim decoding fixtures/qr-code-gs1.png.
const gs1Qr: RawBarcode = {
  format: 'QRCode',
  symbology: 'QRCode',
  bytes: Uint8Array.from(Buffer.from('01095060001343521727123110ABC123', 'latin1')),
  bytesECI: Uint8Array.from(Buffer.from(']Q301095060001343521727123110ABC123', 'latin1')),
  text: '(01)09506000134352(17)271231(10)ABC123',
  contentType: 'GS1',
  hasECI: false,
  ecLevel: 'Q',
  version: '2',
  symbologyIdentifier: ']Q3',
  sequenceSize: -1,
  sequenceIndex: -1,
  sequenceId: '',
  isMirrored: false,
  isInverted: false,
  position: [48, 48, 147, 48, 147, 147, 48, 147],
  orientation: 0,
  extra: '{"DataMask":0,"UEC":1.00,"Version":"2","ECLevel":"Q"}',
};

describe('toScanResult', () => {
  it('maps every field of a GS1 QR code', () => {
    const result = toScanResult(gs1Qr);
    expect(result).toEqual({
      format: 'QRCode',
      symbology: 'QRCode',
      bytes: gs1Qr.bytes,
      bytesECI: gs1Qr.bytesECI,
      text: '(01)09506000134352(17)271231(10)ABC123',
      contentType: 'GS1',
      hasECI: false,
      ecLevel: 'Q',
      version: '2',
      symbologyIdentifier: ']Q3',
      sequence: null,
      isMirrored: false,
      isInverted: false,
      position: [
        { x: 48, y: 48 },
        { x: 147, y: 48 },
        { x: 147, y: 147 },
        { x: 48, y: 147 },
      ],
      orientation: 0,
      extra: { DataMask: 0, UEC: 1, Version: '2', ECLevel: 'Q' },
      lineCount: 0,
    });
  });

  it('turns the frame reader number arrays into Uint8Arrays', () => {
    // "Grüße" in UTF-8, as the Nitro frame reader hands it over.
    const utf8 = [71, 114, 195, 188, 195, 159, 101];
    const result = toScanResult({ ...gs1Qr, bytes: utf8, bytesECI: utf8 });
    expect(result.bytes).toBeInstanceOf(Uint8Array);
    expect(Array.from(result.bytes)).toEqual(utf8);
    expect(new TextDecoder().decode(result.bytesECI)).toBe('Grüße');
  });

  it('reports structured append, including a PDF417 sequence of unknown size', () => {
    expect(
      toScanResult({ ...gs1Qr, sequenceSize: 3, sequenceIndex: 1, sequenceId: '42' }).sequence
    ).toEqual({ size: 3, index: 1, id: '42' });
    expect(
      toScanResult({ ...gs1Qr, sequenceSize: 0, sequenceIndex: 2, sequenceId: 'file' }).sequence
    ).toEqual({ size: 0, index: 2, id: 'file' });
  });

  it('keeps the UPC-E digits zxing puts in extra', () => {
    const upce = toScanResult({
      ...gs1Qr,
      format: 'UPCE',
      symbology: 'EANUPC',
      text: '0012345000065',
      contentType: 'Text',
      extra: '{"UPCE":"01234565"}',
    });
    expect(upce.extra).toEqual({ UPCE: '01234565' });
  });

  it('tolerates an empty or malformed extra', () => {
    expect(toScanResult({ ...gs1Qr, extra: '' }).extra).toEqual({});
    expect(toScanResult({ ...gs1Qr, extra: '[1]' }).extra).toEqual({});
    expect(toScanResult({ ...gs1Qr, extra: '{oops' }).extra).toEqual({});
  });
});

describe('resolveOptions', () => {
  it('defaults to every readable format with every try option on', () => {
    expect(resolveOptions(undefined)).toEqual({
      formats: [],
      tryHarder: true,
      tryRotate: true,
      tryInvert: true,
      tryDownscale: true,
      maxSymbols: 0,
    });
  });

  it('passes overrides through and clamps maxSymbols to what zxing accepts', () => {
    expect(resolveOptions({ formats: ['QRCode'], tryInvert: false, maxSymbols: 1000 })).toEqual({
      formats: ['QRCode'],
      tryHarder: true,
      tryRotate: true,
      tryInvert: false,
      tryDownscale: true,
      maxSymbols: 255,
    });
  });
});
