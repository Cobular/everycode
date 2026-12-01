/**
 * Book and serial numbers: ISBN-10/13 (books), ISSN (periodicals) and ISMN (printed music), as
 * printed ("ISBN 978-0-306-40615-7", "ISSN 0317-8471", "M-2306-7118-7") or as their EAN-13
 * (978/979, 977, 979-0).
 */
import {
  gs1CheckDigit,
  isbn10CheckDigit,
  isGs1Valid,
  isIsbn10Valid,
  isIssnValid,
  issnCheckDigit,
} from '../checksums';
import type { ParsedContent } from './types';
import { Fields, Spans } from './util';

export type BookNumberKind = 'isbn' | 'issn' | 'ismn';

export interface BookNumberData {
  kind: BookNumberKind;
  /** The EAN-13 form (ISBN-13, the 977 ISSN barcode, or ISMN-13). */
  ean13: string;
  /** ISBN-10 for 978 ISBNs; ISSN for 977 barcodes; empty otherwise. */
  short: string;
  /** ISSN barcodes only: the two-digit issue/variant code. */
  variant?: string;
  /** The add-on printed after the main number (price or issue), when present. */
  addOn?: string;
  valid: boolean;
}

function fromEan13(ean: string, addOn?: string): BookNumberData | null {
  if (!/^\d{13}$/.test(ean)) return null;
  const valid = isGs1Valid(ean);
  if (ean.startsWith('9790')) return { kind: 'ismn', ean13: ean, short: '', valid, addOn };
  if (ean.startsWith('977')) {
    const seven = ean.slice(3, 10);
    return {
      kind: 'issn',
      ean13: ean,
      short: `${seven.slice(0, 4)}-${seven.slice(4)}${issnCheckDigit(seven)}`,
      variant: ean.slice(10, 12),
      valid,
      addOn,
    };
  }
  if (ean.startsWith('978') || ean.startsWith('979')) {
    const short = ean.startsWith('978')
      ? ean.slice(3, 12) + isbn10CheckDigit(ean.slice(3, 12))
      : '';
    return { kind: 'isbn', ean13: ean, short, valid, addOn };
  }
  return null;
}

/** Parses any printed or barcode form. Returns null for text that is not one. */
export function parseBookNumber(text: string): BookNumberData | null {
  const t = text.trim();
  const labelled = /^(ISBN|ISSN|ISMN)(?:-1[03])?:?\s*/i.exec(t);
  const body = labelled ? t.slice(labelled[0].length) : t;
  const kindHint = labelled?.[1].toLowerCase() as BookNumberKind | undefined;
  // EAN-13 with an optional 2- or 5-digit add-on.
  const ean = /^(97[789][\d-]{10,14})(?:\s+(\d{2}|\d{5}))?$/.exec(body);
  if (ean) {
    const digits = ean[1].replace(/-/g, '');
    if (digits.length === 13) return fromEan13(digits, ean[2]);
  }
  if (kindHint !== 'issn' && kindHint !== 'ismn') {
    const isbn10 = body.replace(/[-\s]/g, '').toUpperCase();
    if (
      /^\d{9}[\dX]$/.test(isbn10) &&
      (kindHint === 'isbn' || /-|\s/.test(body) || isIsbn10Valid(isbn10))
    ) {
      const ean13 = `978${isbn10.slice(0, 9)}`;
      return {
        kind: 'isbn',
        ean13: ean13 + gs1CheckDigit(ean13),
        short: isbn10,
        valid: isIsbn10Valid(isbn10),
      };
    }
  }
  if (kindHint === 'issn' || /^\d{4}-\d{3}[\dX]$/i.test(body)) {
    const issn = body.replace('-', '').toUpperCase();
    if (/^\d{7}[\dX]$/.test(issn)) {
      const ean13 = `977${issn.slice(0, 7)}00`;
      return {
        kind: 'issn',
        ean13: ean13 + gs1CheckDigit(ean13),
        short: `${issn.slice(0, 4)}-${issn.slice(4)}`,
        variant: '00',
        valid: isIssnValid(issn),
      };
    }
  }
  const ismn10 = /^M-?(\d{4})-?(\d{4})-?(\d)$/i.exec(body.replace(/\s/g, ''));
  if (ismn10) {
    const ean = `9790${ismn10[1]}${ismn10[2]}`;
    return {
      kind: 'ismn',
      ean13: ean + gs1CheckDigit(ean),
      short: '',
      valid: gs1CheckDigit(ean) === Number(ismn10[3]),
    };
  }
  return null;
}

const KIND_LABEL: Record<BookNumberKind, string> = {
  isbn: 'Book',
  issn: 'Periodical',
  ismn: 'Printed music',
};

export function bookNumberContent(text: string): ParsedContent | null {
  const data = parseBookNumber(text);
  if (!data) return null;
  const note = data.valid ? undefined : 'check digit invalid';
  const fields = new Fields();
  if (data.kind === 'isbn') {
    fields
      .add('isbn13', 'ISBN-13', data.ean13, { copyable: true, ...(note ? { note } : {}) })
      .add('isbn10', 'ISBN-10', data.short, { copyable: true });
  } else if (data.kind === 'issn') {
    fields
      .add('issn', 'ISSN', data.short, { copyable: true, ...(note ? { note } : {}) })
      .add('ean13', 'EAN-13', data.ean13, { copyable: true })
      .add('variant', 'Issue variant', data.variant);
  } else {
    fields.add('ismn', 'ISMN', data.ean13, { copyable: true, ...(note ? { note } : {}) });
  }
  fields.add('addOn', data.kind === 'issn' ? 'Issue' : 'Add-on', data.addOn);
  const spans = new Spans();
  const labelled = /^(ISBN|ISSN|ISMN)(?:-1[03])?:?\s*/i.exec(text);
  if (labelled) spans.key(0, labelled[0].length);
  const start = labelled ? labelled[0].length : 0;
  const space = text.indexOf(' ', start);
  spans.value(start, space < 0 ? text.length : space);
  if (space >= 0) spans.value(space + 1, text.length);
  return { type: 'isbn', label: KIND_LABEL[data.kind], fields: fields.list, spans: spans.list };
}
