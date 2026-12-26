import { utf8Encode } from '@/core';

import { contactFileText } from './contactFileText';

const CARD = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'N:Lima;Ana;;;',
  'FN:Ana Lima',
  'TEL;type=CELL:+1 415 555 0132',
  'END:VCARD',
].join('\r\n');

describe('contactFileText', () => {
  it('reads a vCard, with or without a byte order mark', () => {
    expect(contactFileText(utf8Encode(CARD))).toBe(CARD);
    expect(contactFileText(utf8Encode(`\ufeff${CARD}`))).toBe(CARD);
  });

  it('refuses a file with no contact in it', () => {
    expect(() => contactFileText(utf8Encode('BEGIN:VCALENDAR\r\nEND:VCALENDAR'))).toThrow();
  });
});
