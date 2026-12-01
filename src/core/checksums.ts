/**
 * Check-digit algorithms used by the format registry and the parsers. Each `…CheckDigit`
 * computes the digit for a payload without it; each `is…Valid` checks a full number.
 */

const isDigits = (s: string) => /^[0-9]+$/.test(s);

/** GS1 mod-10 (GTIN, SSCC, GLN, ITF-14…): weights 3,1 from the right. */
export function gs1CheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = digits.charCodeAt(digits.length - 1 - i) - 48;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

export function isGs1Valid(number: string): boolean {
  return (
    number.length >= 2 &&
    isDigits(number) &&
    gs1CheckDigit(number.slice(0, -1)) === Number(number[number.length - 1])
  );
}

/** ISBN-10 mod-11 check character ('0'–'9' or 'X'). */
export function isbn10CheckDigit(nine: string): string {
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (10 - i) * (nine.charCodeAt(i) - 48);
  const c = (11 - (sum % 11)) % 11;
  return c === 10 ? 'X' : String(c);
}

export function isIsbn10Valid(isbn: string): boolean {
  const s = isbn.toUpperCase();
  return /^[0-9]{9}[0-9X]$/.test(s) && isbn10CheckDigit(s.slice(0, 9)) === s[9];
}

/** ISSN mod-11 check character for the first seven digits. */
export function issnCheckDigit(seven: string): string {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += (8 - i) * (seven.charCodeAt(i) - 48);
  const c = (11 - (sum % 11)) % 11;
  return c === 10 ? 'X' : String(c);
}

export function isIssnValid(issn: string): boolean {
  const s = issn.replace('-', '').toUpperCase();
  return /^[0-9]{7}[0-9X]$/.test(s) && issnCheckDigit(s.slice(0, 7)) === s[7];
}

/** IBAN mod-97 (ISO 13616). Accepts spaces. */
export function isIbanValid(iban: string): boolean {
  const s = iban.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

/** ISO 11649 creditor reference ("RF18 5390 0754 7034"): mod-97 like an IBAN. */
export function isCreditorReferenceValid(ref: string): boolean {
  const s = ref.replace(/\s/g, '').toUpperCase();
  if (!/^RF[0-9]{2}[A-Z0-9]{1,21}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

/** Swiss QR reference (27 digits): recursive mod-10, the Swiss payment slip algorithm. */
export function isQrReferenceValid(ref: string): boolean {
  const s = ref.replace(/\s/g, '');
  if (!/^[0-9]{27}$/.test(s)) return false;
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
  let carry = 0;
  for (let i = 0; i < 26; i++) carry = table[(carry + (s.charCodeAt(i) - 48)) % 10];
  return (10 - carry) % 10 === Number(s[26]);
}

/** Deutsche Post Leitcode/Identcode check digit: weights 4,9 alternating from the left. */
export function deutschePostCheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++)
    sum += (digits.charCodeAt(i) - 48) * (i % 2 === 0 ? 4 : 9);
  return (10 - (sum % 10)) % 10;
}

export function isDeutschePostValid(number: string): boolean {
  return (
    isDigits(number) &&
    deutschePostCheckDigit(number.slice(0, -1)) === Number(number[number.length - 1])
  );
}

/** PZN (Pharmazentralnummer) mod-11: PZN8 weights 1..7, PZN7 weights 2..7. */
export function isPznValid(pzn: string): boolean {
  if (!/^[0-9]{7,8}$/.test(pzn)) return false;
  const body = pzn.slice(0, -1);
  const start = pzn.length === 8 ? 1 : 2;
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (body.charCodeAt(i) - 48) * (start + i);
  const c = sum % 11;
  return c !== 10 && c === Number(pzn[pzn.length - 1]);
}

const CODE39 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';

/** Code 39 / HIBC mod-43 check character. */
export function mod43CheckChar(data: string): string {
  let sum = 0;
  for (const ch of data) {
    const v = CODE39.indexOf(ch);
    if (v < 0) return '';
    sum += v;
  }
  return CODE39[sum % 43];
}

/** VIN check digit (position 9) per ISO 3779 / 49 CFR 565. */
export function vinCheckDigit(vin: string): string {
  const values: Record<string, number> = {};
  '0123456789'.split('').forEach((d, i) => (values[d] = i));
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const letterValues = [1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 7, 9, 2, 3, 4, 5, 6, 7, 8, 9];
  letters.split('').forEach((l, i) => (values[l] = letterValues[i]));
  const weights = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += (values[vin[i]] ?? 0) * weights[i];
  const c = sum % 11;
  return c === 10 ? 'X' : String(c);
}

/** Italian Pharmacode (Code 32) check digit over the first eight digits. */
export function code32CheckDigit(eight: string): number {
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const d = eight.charCodeAt(i) - 48;
    if (i % 2 === 0) sum += d;
    else sum += Math.floor((d * 2) / 10) + ((d * 2) % 10);
  }
  return sum % 10;
}
