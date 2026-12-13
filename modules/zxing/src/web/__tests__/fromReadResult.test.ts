import {
  fromReadResult,
  scaleResult,
  toWasmReaderOptions,
  type WasmReadResult,
} from '../fromReadResult';
import { assertOwnOrigin, isOwnOrigin, wasmOverrides } from '../wasm';

const latin1 = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));

// Captured from zxing-wasm 3.1.8 reading fixtures/qr-code-gs1.png.
const gs1Qr: WasmReadResult = {
  format: 'QRCode',
  symbology: 'QRCode',
  bytes: latin1('01095060001343521727123110ABC123'),
  bytesECI: latin1(']Q301095060001343521727123110ABC123'),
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
  position: {
    topLeft: { x: 48, y: 48 },
    topRight: { x: 248, y: 48 },
    bottomRight: { x: 248, y: 248 },
    bottomLeft: { x: 48, y: 248 },
  },
  rotation: 0,
  extra: '{"DataMask":0,"UEC":1.00,"Version":"2","ECLevel":"Q"}',
  lineCount: 0,
};

describe('fromReadResult', () => {
  it('maps every field of a GS1 QR code the way the native reader does', () => {
    expect(fromReadResult(gs1Qr)).toEqual({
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
        { x: 248, y: 48 },
        { x: 248, y: 248 },
        { x: 48, y: 248 },
      ],
      orientation: 0,
      extra: { DataMask: 0, UEC: 1, Version: '2', ECLevel: 'Q' },
      lineCount: 0,
    });
  });

  it('keeps corner order TL, TR, BR, BL for a rotated, mirrored, inverted symbol', () => {
    const result = fromReadResult({
      ...gs1Qr,
      format: 'DataMatrix',
      symbology: 'DataMatrix',
      symbologyIdentifier: ']d2',
      position: {
        topLeft: { x: 300, y: 40 },
        topRight: { x: 300, y: 240 },
        bottomRight: { x: 100, y: 240 },
        bottomLeft: { x: 100, y: 40 },
      },
      rotation: 90,
      isMirrored: true,
      isInverted: true,
    });
    expect(result.position).toEqual([
      { x: 300, y: 40 },
      { x: 300, y: 240 },
      { x: 100, y: 240 },
      { x: 100, y: 40 },
    ]);
    expect(result.orientation).toBe(90);
    expect(result.isMirrored).toBe(true);
    expect(result.isInverted).toBe(true);
  });

  it('reports structured append sequences', () => {
    const result = fromReadResult({
      ...gs1Qr,
      sequenceSize: 4,
      sequenceIndex: 2,
      sequenceId: '97',
    });
    expect(result.sequence).toEqual({ size: 4, index: 2, id: '97' });
  });

  it('treats an unknown content type as Binary and bad extra JSON as empty', () => {
    const result = fromReadResult({
      ...gs1Qr,
      contentType: 'Unknown' as WasmReadResult['contentType'],
      extra: 'not json',
    });
    expect(result.contentType).toBe('Binary');
    expect(result.extra).toEqual({});
  });
});

describe('toWasmReaderOptions', () => {
  it('defaults to every readable format, every "try", and zxing’s maximum symbol count', () => {
    expect(toWasmReaderOptions(undefined)).toEqual({
      formats: [],
      tryHarder: true,
      tryRotate: true,
      tryInvert: true,
      tryDownscale: true,
      maxNumberOfSymbols: 255,
      eanAddOnSymbol: 'Read',
      returnErrors: false,
    });
  });

  it('passes formats and limits through', () => {
    const options = toWasmReaderOptions({
      formats: ['QRCode', 'EAN13'],
      maxSymbols: 1,
      tryHarder: false,
    });
    expect(options.formats).toEqual(['QRCode', 'EAN13']);
    expect(options.maxNumberOfSymbols).toBe(1);
    expect(options.tryHarder).toBe(false);
  });
});

describe('scaleResult', () => {
  it('scales corner points back to the full-size image', () => {
    const scaled = scaleResult(fromReadResult(gs1Qr), 2);
    expect(scaled.position[2]).toEqual({ x: 496, y: 496 });
    expect(scaled.text).toBe(gs1Qr.text);
  });
});

describe('wasm loading stays on our own origin', () => {
  const origin = 'https://everycode.cobular.com';

  it('accepts our own asset URLs and data: URLs', () => {
    expect(isOwnOrigin(`${origin}/assets/zxing_reader.abc.wasm`, origin)).toBe(true);
    expect(isOwnOrigin('/assets/zxing_reader.abc.wasm', origin)).toBe(true);
    expect(isOwnOrigin('data:application/wasm;base64,AGFzbQ==', origin)).toBe(true);
  });

  it('refuses zxing-wasm’s default CDN and any other host', () => {
    const cdn = 'https://fastly.jsdelivr.net/npm/zxing-wasm@3.1.8/dist/reader/zxing_reader.wasm';
    expect(isOwnOrigin(cdn, origin)).toBe(false);
    expect(isOwnOrigin('https://unpkg.com/zxing-wasm/dist/reader/zxing_reader.wasm', origin)).toBe(
      false
    );
    expect(() => assertOwnOrigin(cdn, origin)).toThrow(/refusing/);
  });

  it('hands Emscripten the bytes and points every .wasm lookup at our URL', () => {
    const binary = new ArrayBuffer(8);
    const url = `${origin}/assets/zxing_reader.abc.wasm`;
    const overrides = wasmOverrides(url, binary);
    expect(overrides.wasmBinary).toBe(binary);
    expect(overrides.locateFile('zxing_reader.wasm', 'https://fastly.jsdelivr.net/')).toBe(url);
    expect(overrides.locateFile('zxing_full.wasm', '')).toBe(url);
  });
});
