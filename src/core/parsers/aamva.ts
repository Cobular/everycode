/**
 * AAMVA DL/ID card design standard (the PDF417 on North American driver's licences and ID
 * cards): header, subfile directory and the DL/ID data elements.
 */
import type { ParsedContent } from './types';
import { Fields, formatDate, Spans, titleCase } from './util';

export interface AamvaData {
  /** Issuer Identification Number (6 digits). */
  iin: string;
  /** AAMVA standard version (two digits). */
  version: number;
  /** 'DL' (driver's licence) or 'ID' (identification card). */
  documentType: 'DL' | 'ID' | string;
  /** Data elements by their three-letter id ("DCS", "DAQ"…), raw values. */
  elements: Record<string, string>;
}

const ELEMENT_LABELS: Record<string, string> = {
  DAQ: 'Licence number',
  DCS: 'Family name',
  DAC: 'Given name',
  DAD: 'Middle name',
  DBB: 'Date of birth',
  DBA: 'Expires',
  DBD: 'Issued',
  DBC: 'Sex',
  DAY: 'Eyes',
  DAU: 'Height',
  DAW: 'Weight (lb)',
  DAZ: 'Hair',
  DAG: 'Street',
  DAH: 'Street 2',
  DAI: 'City',
  DAJ: 'State',
  DAK: 'Postal code',
  DCG: 'Country',
  DCA: 'Class',
  DCB: 'Restrictions',
  DCD: 'Endorsements',
  DCF: 'Document discriminator',
  DCK: 'Inventory control',
  DDA: 'Compliance',
  DDB: 'Card revision',
  DDK: 'Organ donor',
  DDL: 'Veteran',
};

const DATE_ELEMENTS = new Set(['DBB', 'DBA', 'DBD', 'DDB', 'DDC', 'DDH', 'DDI', 'DDJ']);

/** US cards use MMDDCCYY, Canadian cards CCYYMMDD. */
export function aamvaDate(value: string, country: string): string {
  if (!/^\d{8}$/.test(value)) return value;
  const ymd =
    country === 'CAN' || /^(19|20)\d{2}(0[1-9]|1[0-2])/.test(value)
      ? [value.slice(0, 4), value.slice(4, 6), value.slice(6, 8)]
      : [value.slice(4, 8), value.slice(0, 2), value.slice(2, 4)];
  const [y, m, d] = ymd.map(Number);
  return m >= 1 && m <= 12 ? formatDate(y, m, d) : value;
}

const SEX: Record<string, string> = {
  '1': 'Male',
  '2': 'Female',
  '9': 'Not specified',
  M: 'Male',
  F: 'Female',
  X: 'X',
};

export function parseAamva(text: string): { data: AamvaData; spans: Spans } | null {
  const header = /^@\n?\u001e?\r?(ANSI |AAMVA)(\d{6})(\d{2})(\d{2})?(\d{2})/.exec(text);
  if (!header) return null;
  const prefixStart = header[0].indexOf(header[1]);
  const prefixEnd = prefixStart + header[1].length;
  const spans = new Spans()
    .punct(0, prefixStart)
    .key(prefixStart, prefixEnd)
    .value(prefixEnd, header[0].length);
  const version = Number(header[3]);
  const entries = Number(header[5]);
  let pos = header[0].length;
  const subfiles: { type: string; offset: number; length: number }[] = [];
  for (let i = 0; i < entries && pos + 10 <= text.length; i++) {
    const type = text.slice(pos, pos + 2);
    const offset = Number(text.slice(pos + 2, pos + 6));
    const length = Number(text.slice(pos + 6, pos + 10));
    spans.key(pos, pos + 2).value(pos + 2, pos + 10);
    subfiles.push({ type, offset, length });
    pos += 10;
  }
  const main = subfiles.find((s) => s.type === 'DL' || s.type === 'ID') ?? subfiles[0];
  if (!main) return null;
  // Offsets are often off by a byte or two in the wild: trust the designator, not the offset.
  let start = text.slice(main.offset, main.offset + 2) === main.type ? main.offset : -1;
  if (start < 0) start = text.indexOf(main.type, pos);
  if (start < 0) return null;
  spans.key(start, start + 2);
  const elements: Record<string, string> = {};
  let i = start + 2;
  while (i < text.length) {
    const end = text.slice(i).search(/[\n\r]/);
    const lineEnd = end < 0 ? text.length : i + end;
    const line = text.slice(i, lineEnd);
    const m = /^([A-Z]{3})(.*)$/.exec(line);
    if (m) {
      if (!(m[1] in elements)) elements[m[1]] = m[2].trim();
      spans.key(i, i + 3).value(i + 3, lineEnd);
    }
    if (lineEnd < text.length) spans.punct(lineEnd, lineEnd + 1);
    if (text[lineEnd] === '\r') break; // end of subfile
    i = lineEnd + 1;
  }
  if (!elements.DAQ && !elements.DCS && !elements.DAA) return null;
  return { data: { iin: header[2], version, documentType: main.type, elements }, spans };
}

/** "Michael John Sample" from the name elements (or the v1 full-name element DAA). */
export function aamvaFullName(e: Record<string, string>): string {
  if (e.DCS || e.DAC) {
    const middle = (e.DAD ?? '').replace(/^NONE$/i, '');
    return titleCase(
      [e.DAC ?? e.DCT ?? '', middle, e.DCS ?? ''].filter((s) => s.trim() !== '').join(' ')
    );
  }
  if (e.DAA) {
    const [last = '', first = '', middle = ''] = e.DAA.split(/[,$]/);
    return titleCase([first, middle, last].filter((s) => s.trim() !== '').join(' '));
  }
  return '';
}

export function aamvaContent(text: string): ParsedContent | null {
  const parsed = parseAamva(text);
  if (!parsed) return null;
  const e = parsed.data.elements;
  const country = e.DCG ?? 'USA';
  const fields = new Fields().add('name', 'Name', aamvaFullName(e), { copyable: true });
  const address = [
    e.DAG,
    e.DAH,
    e.DAI,
    [e.DAJ, (e.DAK ?? '').replace(/0000$/, '').trim()].filter(Boolean).join(' '),
  ]
    .filter((s) => s && s.trim() !== '')
    .join(', ');
  for (const id of ['DAQ', 'DBB', 'DBA', 'DBD', 'DBC', 'DAU', 'DAY', 'DAZ', 'DCA', 'DCB', 'DCD']) {
    const raw = e[id];
    if (raw === undefined) continue;
    let value = raw;
    if (DATE_ELEMENTS.has(id)) value = aamvaDate(raw, country);
    else if (id === 'DBC') value = SEX[raw] ?? raw;
    else if (id === 'DCB' || id === 'DCD') value = /^NONE$/i.test(raw) ? '' : raw;
    fields.add(id, ELEMENT_LABELS[id] ?? id, value, { copyable: id === 'DAQ' });
  }
  fields.add('address', 'Address', address, { copyable: true });
  fields.add('DCG', 'Country', e.DCG);
  fields.add('iin', 'Issuer (IIN)', parsed.data.iin);
  fields.add('DCF', ELEMENT_LABELS.DCF, e.DCF);
  return {
    type: 'aamva',
    label: parsed.data.documentType === 'ID' ? 'ID card' : "Driver's licence",
    fields: fields.list,
    spans: parsed.spans.list,
  };
}
