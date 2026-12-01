/**
 * Payment slips: the EPC QR code (SEPA credit transfer, "GiroCode", EPC069-12) and the Swiss
 * QR-bill (SIX Swiss Payment Standards, "SPC"). Everycode only shows these; it never pays.
 */
import { isCreditorReferenceValid, isIbanValid, isQrReferenceValid } from '../checksums';
import type { ParsedContent } from './types';
import { Fields, groupFours, linesWithOffsets, Spans } from './util';

// ---------------------------------------------------------------------------------------------
// EPC / GiroCode

export interface EpcData {
  version: string;
  /** Character set code: 1 = UTF-8 … 8 = ISO 8859-15. */
  charset: string;
  bic: string;
  name: string;
  iban: string;
  /** "EUR12.30" as written, or ''. */
  amount: string;
  purpose: string;
  reference: string;
  text: string;
  information: string;
}

export function parseEpc(text: string): { data: EpcData; spans: Spans } | null {
  const lines = linesWithOffsets(text);
  if (lines.length < 7 || lines[0].line !== 'BCD' || !/^00[12]$/.test(lines[1].line)) return null;
  if (lines[3].line !== 'SCT') return null;
  const spans = new Spans();
  lines.forEach((l, i) => {
    if (i <= 3) spans.key(l.start, l.end);
    else spans.value(l.start, l.end);
    if (l.end < text.length) spans.punct(l.end, l.end + (text[l.end] === '\r' ? 2 : 1));
  });
  const at = (i: number) => lines[i]?.line.trim() ?? '';
  return {
    data: {
      version: at(1),
      charset: at(2),
      bic: at(4),
      name: at(5),
      iban: at(6).replace(/\s/g, ''),
      amount: at(7),
      purpose: at(8),
      reference: at(9),
      text: at(10),
      information: at(11),
    },
    spans,
  };
}

/** "EUR12.3" → "EUR 12.30". */
export function formatAmount(amount: string, currency = ''): string {
  const m = /^([A-Z]{3})?(\d+(?:\.\d{1,2})?)$/.exec(amount.trim());
  if (!m) return amount;
  const cur = m[1] ?? currency;
  const [whole, frac = ''] = m[2].split('.');
  return `${cur ? `${cur} ` : ''}${whole}.${frac.padEnd(2, '0')}`;
}

export function epcContent(text: string): ParsedContent | null {
  const parsed = parseEpc(text);
  if (!parsed) return null;
  const d = parsed.data;
  const fields = new Fields()
    .add('name', 'Beneficiary', d.name, { copyable: true })
    .add('iban', 'IBAN', groupFours(d.iban), {
      copyable: true,
      ...(isIbanValid(d.iban) ? {} : { note: 'check digits invalid' }),
    })
    .add('bic', 'BIC', d.bic, { copyable: true })
    .add('amount', 'Amount', d.amount ? formatAmount(d.amount) : undefined, { copyable: true })
    .add('purpose', 'Purpose', d.purpose)
    .add('reference', 'Reference', d.reference, { copyable: true })
    .add('text', 'Remittance', d.text, { copyable: true })
    .add('information', 'Note', d.information);
  return { type: 'epc', label: 'SEPA transfer', fields: fields.list, spans: parsed.spans.list };
}

// ---------------------------------------------------------------------------------------------
// Swiss QR-bill

export interface SwissAddress {
  /** 'S' structured or 'K' combined (two address lines). */
  type: string;
  name: string;
  line1: string;
  line2: string;
  postcode: string;
  town: string;
  country: string;
}

export interface SwissQrData {
  version: string;
  iban: string;
  creditor: SwissAddress;
  amount: string;
  currency: string;
  debtor?: SwissAddress;
  referenceType: 'QRR' | 'SCOR' | 'NON' | string;
  reference: string;
  message: string;
  billInformation: string;
  alternativeSchemes: string[];
}

function address(lines: string[], at: number): SwissAddress {
  return {
    type: lines[at] ?? '',
    name: lines[at + 1] ?? '',
    line1: lines[at + 2] ?? '',
    line2: lines[at + 3] ?? '',
    postcode: lines[at + 4] ?? '',
    town: lines[at + 5] ?? '',
    country: lines[at + 6] ?? '',
  };
}

export function formatSwissAddress(a: SwissAddress): string {
  const parts =
    a.type === 'K'
      ? [a.name, a.line1, a.line2, a.country]
      : [
          a.name,
          [a.line1, a.line2].filter(Boolean).join(' '),
          [a.postcode, a.town].filter(Boolean).join(' '),
          a.country,
        ];
  return parts.filter((p) => p && p.trim() !== '').join(', ');
}

/** QR reference in blocks: "21 00000 00003 13947 14300 09017". */
export function formatQrReference(ref: string): string {
  const s = ref.replace(/\s/g, '');
  return s.length === 27 ? `${s.slice(0, 2)} ${s.slice(2).replace(/(.{5})(?=.)/g, '$1 ')}` : s;
}

export function parseSwissQr(text: string): { data: SwissQrData; spans: Spans } | null {
  const ls = linesWithOffsets(text);
  if (ls.length < 31 || ls[0].line !== 'SPC' || !/^0[12]00$/.test(ls[1].line)) return null;
  const lines = ls.map((l) => l.line.trim());
  const trailer = lines.indexOf('EPD', 30);
  if (trailer < 0) return null;
  const spans = new Spans();
  ls.forEach((l, i) => {
    if (i <= 2 || i === trailer) spans.key(l.start, l.end);
    else spans.value(l.start, l.end);
    if (l.end < text.length) spans.punct(l.end, l.end + (text[l.end] === '\r' ? 2 : 1));
  });
  const debtor = address(lines, 20);
  return {
    data: {
      version: lines[1],
      iban: lines[3].replace(/\s/g, ''),
      creditor: address(lines, 4),
      amount: lines[18],
      currency: lines[19],
      ...(debtor.name ? { debtor } : {}),
      referenceType: lines[27],
      reference: lines[28],
      message: lines[29],
      billInformation: lines[trailer + 1] ?? '',
      alternativeSchemes: lines.slice(trailer + 2).filter((l) => l !== ''),
    },
    spans,
  };
}

/** QR-IBANs have an institution id of 30000–31999 and require a QR reference. */
export function isQrIban(iban: string): boolean {
  const iid = Number(iban.slice(4, 9));
  return /^(CH|LI)/.test(iban) && iid >= 30000 && iid <= 31999;
}

export function swissQrContent(text: string): ParsedContent | null {
  const parsed = parseSwissQr(text);
  if (!parsed) return null;
  const d = parsed.data;
  const refValid =
    d.referenceType === 'QRR'
      ? isQrReferenceValid(d.reference)
      : d.referenceType === 'SCOR'
        ? isCreditorReferenceValid(d.reference)
        : true;
  const fields = new Fields()
    .add('iban', isQrIban(d.iban) ? 'QR-IBAN' : 'Account', groupFours(d.iban), {
      copyable: true,
      ...(isIbanValid(d.iban) ? {} : { note: 'check digits invalid' }),
    })
    .add('creditor', 'Payable to', formatSwissAddress(d.creditor), { copyable: true })
    .add('amount', 'Amount', d.amount ? formatAmount(d.amount, d.currency) : d.currency, {
      copyable: true,
    })
    .add('debtor', 'Payable by', d.debtor ? formatSwissAddress(d.debtor) : undefined)
    .add(
      'reference',
      'Reference',
      d.referenceType === 'QRR'
        ? formatQrReference(d.reference)
        : d.referenceType === 'SCOR'
          ? groupFours(d.reference)
          : d.reference,
      { copyable: true, ...(refValid ? {} : { note: 'check digit invalid' }) }
    )
    .add('message', 'Message', d.message, { copyable: true })
    .add('billInformation', 'Billing information', d.billInformation);
  return { type: 'swissqr', label: 'Swiss QR-bill', fields: fields.list, spans: parsed.spans.list };
}
