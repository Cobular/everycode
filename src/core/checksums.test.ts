import {
  code32CheckDigit,
  deutschePostCheckDigit,
  gs1CheckDigit,
  isbn10CheckDigit,
  isCreditorReferenceValid,
  isDeutschePostValid,
  isGs1Valid,
  isIbanValid,
  isIsbn10Valid,
  isIssnValid,
  isPznValid,
  isQrReferenceValid,
  issnCheckDigit,
  mod43CheckChar,
  vinCheckDigit,
} from './checksums';
import { sha256Hex } from './hash';
import { utf8Encode } from './bytes';

describe('check digits', () => {
  it('GS1 mod-10 on real GTINs and SSCCs', () => {
    expect(gs1CheckDigit('590123412345')).toBe(7);
    expect(gs1CheckDigit('03600029145')).toBe(2);
    expect(isGs1Valid('5901234123457')).toBe(true);
    expect(isGs1Valid('09521234543213')).toBe(true);
    expect(isGs1Valid('095287654321012346')).toBe(true);
    expect(isGs1Valid('5901234123458')).toBe(false);
    expect(isGs1Valid('5')).toBe(false);
  });

  it('ISBN-10 and ISSN mod-11', () => {
    expect(isbn10CheckDigit('030640615')).toBe('2');
    expect(isbn10CheckDigit('080442957')).toBe('X');
    expect(isIsbn10Valid('0306406152')).toBe(true);
    expect(isIsbn10Valid('080442957x')).toBe(true);
    expect(isIsbn10Valid('0306406153')).toBe(false);
    expect(issnCheckDigit('0317847')).toBe('1');
    expect(isIssnValid('0317-8471')).toBe(true);
    expect(isIssnValid('0317-8472')).toBe(false);
  });

  it('IBAN and creditor references', () => {
    expect(isIbanValid('BE72000000001616')).toBe(true);
    expect(isIbanValid('CH58 0079 1123 0008 8901 2')).toBe(true);
    expect(isIbanValid('GB82 WEST 1234 5698 7654 32')).toBe(true);
    expect(isIbanValid('GB82 WEST 1234 5698 7654 33')).toBe(false);
    expect(isIbanValid('not an iban')).toBe(false);
    expect(isCreditorReferenceValid('RF18 5390 0754 7034')).toBe(true);
    expect(isCreditorReferenceValid('RF18539007547035')).toBe(false);
    expect(isCreditorReferenceValid('XX18')).toBe(false);
  });

  it('Swiss QR reference recursive mod-10', () => {
    expect(isQrReferenceValid('210000000003139471430009017')).toBe(true);
    expect(isQrReferenceValid('21 00000 00003 13947 14300 09017')).toBe(true);
    expect(isQrReferenceValid('210000000003139471430009018')).toBe(false);
    expect(isQrReferenceValid('123')).toBe(false);
  });

  it('Deutsche Post Leitcode and Identcode', () => {
    expect(deutschePostCheckDigit('2134807501640')).toBe(1);
    expect(isDeutschePostValid('21348075016401')).toBe(true);
    expect(isDeutschePostValid('563102430313')).toBe(true);
    expect(isDeutschePostValid('563102430314')).toBe(false);
  });

  it('PZN, Code 32, mod-43 and VIN', () => {
    expect(isPznValid('12345678')).toBe(true);
    expect(isPznValid('1234562')).toBe(true);
    expect(isPznValid('12345679')).toBe(false);
    expect(isPznValid('123')).toBe(false);
    expect(code32CheckDigit('01234567')).toBe(6);
    expect(mod43CheckChar('+A999BJC5D6E71')).toBe('.');
    expect(mod43CheckChar('LOGMARS123')).toBe('P');
    expect(mod43CheckChar('a')).toBe('');
    expect(vinCheckDigit('1M8GDM9AXKP042788')).toBe('X');
    expect(vinCheckDigit('11111111111111111')).toBe('1');
  });
});

describe('sha256', () => {
  it('matches the FIPS 180-4 test vectors', () => {
    expect(sha256Hex(utf8Encode(''))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(sha256Hex(utf8Encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(sha256Hex(utf8Encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
    );
  });

  it('matches Node crypto on a multi-block payload', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createHash } = require('node:crypto') as typeof import('node:crypto');
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) & 0xff);
    expect(sha256Hex(bytes)).toBe(createHash('sha256').update(bytes).digest('hex'));
  });
});
