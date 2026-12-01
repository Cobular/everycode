/**
 * IATA Bar Coded Boarding Pass (Resolution 792), format "M": the mandatory items for every
 * leg, plus the conditional items that are commonly present (version, issue date, ticket and
 * frequent-flyer numbers, baggage allowance).
 */
import type { ParsedContent } from './types';
import { Fields, formatDate, Spans, titleCase } from './util';

export interface BcbpLeg {
  pnr: string;
  from: string;
  to: string;
  carrier: string;
  flightNumber: string;
  /** Day of the year (1–366) of the flight. */
  julianDate: number;
  compartment: string;
  seat: string;
  sequence: string;
  passengerStatus: string;
  // Conditional items, when present.
  airlineNumericCode?: string;
  documentSerial?: string;
  marketingCarrier?: string;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
  freeBaggage?: string;
}

export interface BcbpData {
  passengerName: string;
  electronicTicket: boolean;
  legs: BcbpLeg[];
  version?: string;
  /** Last digit of the issue year and day of year ("6326"), when present. */
  issueDate?: string;
  documentType?: string;
  issuer?: string;
  /** Security data after "^", when present. */
  security?: string;
}

const hexLength = (s: string) => (/^[0-9A-F]{2}$/i.test(s) ? parseInt(s, 16) : NaN);

class Reader {
  pos: number;

  constructor(
    readonly text: string,
    readonly spans: Spans,
    start = 0
  ) {
    this.pos = start;
  }

  take(n: number, role: 'value' | 'punct' | 'key' = 'value'): string {
    const s = this.text.slice(this.pos, this.pos + n);
    this.spans.add(role, this.pos, this.pos + s.length);
    this.pos += s.length;
    return s;
  }

  get left(): number {
    return this.text.length - this.pos;
  }
}

/** Seat "001A" → "1A"; "INF" and other words unchanged. */
export function formatSeat(seat: string): string {
  return seat.trim().replace(/^0+(?=\d)/, '');
}

/** Flight "AC " + "0834 " → "AC 834". */
export function formatFlight(carrier: string, number: string): string {
  return `${carrier.trim()} ${number.trim().replace(/^0+(?=\d)/, '')}`.trim();
}

function parseConditionalUnique(r: Reader, end: number, data: BcbpData): void {
  // '>' + version + size of the unique block.
  r.take(1, 'punct');
  data.version = r.take(1, 'key');
  const uniqueSize = hexLength(r.take(2, 'punct'));
  if (Number.isNaN(uniqueSize)) return;
  const uniqueEnd = Math.min(r.pos + uniqueSize, end);
  const field = (n: number) => (r.pos + n <= uniqueEnd ? r.take(n) : '');
  field(1); // passenger description
  field(1); // source of check-in
  field(1); // source of boarding pass issuance
  data.issueDate = field(4).trim() || undefined;
  data.documentType = field(1).trim() || undefined;
  data.issuer = field(3).trim() || undefined;
  if (r.pos < uniqueEnd) r.take(uniqueEnd - r.pos); // baggage tag numbers
}

function parseConditionalRepeated(r: Reader, end: number, leg: BcbpLeg): void {
  if (r.pos + 2 > end) return;
  const size = hexLength(r.take(2, 'punct'));
  if (Number.isNaN(size)) return;
  const blockEnd = Math.min(r.pos + size, end);
  const field = (n: number) => (r.pos + n <= blockEnd ? r.take(n).trim() : '');
  leg.airlineNumericCode = field(3) || undefined;
  leg.documentSerial = field(10) || undefined;
  field(1); // selectee indicator
  field(1); // international documentation verification
  leg.marketingCarrier = field(3) || undefined;
  leg.frequentFlyerAirline = field(3) || undefined;
  leg.frequentFlyerNumber = field(16) || undefined;
  field(1); // ID/AD indicator
  leg.freeBaggage = field(3) || undefined;
  if (r.pos < blockEnd) r.take(blockEnd - r.pos);
}

export function parseBcbp(text: string): { data: BcbpData; spans: Spans } | null {
  if (!/^M[1-9]/.test(text) || text.length < 60) return null;
  const legCount = Number(text[1]);
  const spans = new Spans();
  const r = new Reader(text, spans);
  r.take(1, 'key');
  r.take(1, 'key');
  const data: BcbpData = {
    passengerName: r.take(20).trim(),
    electronicTicket: r.take(1, 'key') === 'E',
    legs: [],
  };
  for (let i = 0; i < legCount; i++) {
    if (r.left < 37) return i === 0 ? null : { data, spans };
    const leg: BcbpLeg = {
      pnr: r.take(7).trim(),
      from: r.take(3),
      to: r.take(3),
      carrier: r.take(3).trim(),
      flightNumber: r.take(5).trim(),
      julianDate: Number(r.take(3)),
      compartment: r.take(1),
      seat: r.take(4).trim(),
      sequence: r.take(5).trim(),
      passengerStatus: r.take(1),
    };
    if (!/^[A-Z]{3}$/.test(leg.from) || !/^[A-Z]{3}$/.test(leg.to)) return null;
    const size = hexLength(r.take(2, 'punct'));
    if (Number.isNaN(size)) return null;
    const end = Math.min(r.pos + size, text.length);
    if (size > 0) {
      if (i === 0 && text[r.pos] === '>') parseConditionalUnique(r, end, data);
      parseConditionalRepeated(r, end, leg);
      if (r.pos < end) r.take(end - r.pos); // airline individual use
    }
    data.legs.push(leg);
  }
  if (text[r.pos] === '^') {
    r.take(1, 'punct');
    data.security = text.slice(r.pos);
    spans.value(r.pos, text.length);
  }
  return { data, spans };
}

/**
 * The calendar date of a leg. BCBP stores only the day of the year, so the year comes from
 * the issue date when present (its last digit), else the year that puts the flight nearest to
 * `now`; either way it is inferred.
 */
export function bcbpFlightDate(
  julian: number,
  now: Date,
  issueDate?: string
): { year: number; month: number; day: number } | null {
  if (!(julian >= 1 && julian <= 366)) return null;
  const toDate = (year: number) => new Date(Date.UTC(year, 0, julian));
  let year = now.getUTCFullYear();
  if (issueDate && /^\d{4}$/.test(issueDate)) {
    const digit = Number(issueDate[0]);
    const issueJulian = Number(issueDate.slice(1));
    const issueYear = year - ((((year - digit) % 10) + 10) % 10);
    year = julian < issueJulian ? issueYear + 1 : issueYear;
  } else {
    const candidates = [year - 1, year, year + 1];
    year = candidates.reduce((best, y) =>
      Math.abs(toDate(y).getTime() - now.getTime()) <
      Math.abs(toDate(best).getTime() - now.getTime())
        ? y
        : best
    );
  }
  const d = toDate(year);
  if (d.getUTCFullYear() !== year) return null;
  return { year, month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** "DESMARAIS/LUC" → "Luc Desmarais". */
export function passengerDisplayName(name: string): string {
  const [last, first = ''] = name.split('/');
  return titleCase([first.trim(), last.trim()].filter((s) => s !== '').join(' '));
}

export function bcbpContent(text: string, now = new Date()): ParsedContent | null {
  const parsed = parseBcbp(text);
  if (!parsed) return null;
  const { data } = parsed;
  const fields = new Fields().add(
    'passenger',
    'Passenger',
    passengerDisplayName(data.passengerName),
    {
      copyable: true,
    }
  );
  data.legs.forEach((leg, i) => {
    const p = data.legs.length > 1 ? `leg${i + 1}.` : '';
    const prefix = data.legs.length > 1 ? `Flight ${i + 1} · ` : '';
    const date = bcbpFlightDate(leg.julianDate, now, data.issueDate);
    fields
      .add(`${p}route`, `${prefix}Route`, `${leg.from} → ${leg.to}`)
      .add(`${p}flight`, `${prefix}Flight`, formatFlight(leg.carrier, leg.flightNumber), {
        copyable: true,
      })
      .add(
        `${p}date`,
        `${prefix}Date`,
        date ? formatDate(date.year, date.month, date.day) : undefined,
        {
          note: data.issueDate ? 'year inferred from issue date' : 'year inferred',
        }
      )
      .add(`${p}seat`, `${prefix}Seat`, formatSeat(leg.seat))
      .add(`${p}class`, `${prefix}Class`, leg.compartment.trim())
      .add(`${p}pnr`, `${prefix}Booking reference`, leg.pnr, { copyable: true })
      .add(`${p}sequence`, `${prefix}Sequence`, leg.sequence.replace(/^0+(?=\d)/, ''))
      .add(
        `${p}ticket`,
        `${prefix}Ticket`,
        leg.airlineNumericCode && leg.documentSerial
          ? `${leg.airlineNumericCode}${leg.documentSerial}`
          : undefined,
        { copyable: true }
      )
      .add(
        `${p}frequentFlyer`,
        `${prefix}Frequent flyer`,
        leg.frequentFlyerNumber
          ? `${leg.frequentFlyerAirline ?? ''} ${leg.frequentFlyerNumber}`.trim()
          : undefined,
        { copyable: true }
      )
      .add(`${p}baggage`, `${prefix}Baggage`, leg.freeBaggage);
  });
  return { type: 'bcbp', label: 'Boarding pass', fields: fields.list, spans: parsed.spans.list };
}
