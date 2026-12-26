import type { Span } from '../bytes';

/** The content types a code can hold (DESIGN.md, "Data model", `parsedType`). */
export type ParsedType =
  | 'wifi'
  | 'url'
  | 'vcard'
  | 'mecard'
  | 'vevent'
  | 'gs1'
  | 'bcbp'
  | 'aamva'
  | 'isbn'
  | 'geo'
  | 'tel'
  | 'sms'
  | 'email'
  | 'otpauth'
  | 'epc'
  | 'swissqr'
  | 'text';

export const PARSED_TYPES: readonly ParsedType[] = [
  'wifi',
  'url',
  'vcard',
  'mecard',
  'vevent',
  'gs1',
  'bcbp',
  'aamva',
  'isbn',
  'geo',
  'tel',
  'sms',
  'email',
  'otpauth',
  'epc',
  'swissqr',
  'text',
];

/** The short type name for the `<format> · <type>` line (DESIGN.md, "Copy"). */
export const TYPE_NAMES: Record<ParsedType, string> = {
  wifi: 'Wi-Fi',
  url: 'Link',
  vcard: 'Contact',
  mecard: 'Contact',
  vevent: 'Event',
  gs1: 'GS1',
  bcbp: 'Boarding pass',
  aamva: 'Licence',
  isbn: 'Book',
  geo: 'Location',
  tel: 'Phone',
  sms: 'Message',
  email: 'Email',
  otpauth: 'One-time code',
  epc: 'Payment',
  swissqr: 'QR-bill',
  text: 'Text',
};

export interface ParsedField {
  /** Stable machine key, e.g. "ssid", "ai01", "leg1.seat". */
  key: string;
  /** Display label, e.g. "Network". */
  label: string;
  /** Display value (already formatted). */
  value: string;
  /** Masked until revealed (Wi-Fi passwords, OTP secrets). */
  secret?: boolean;
  /** Shows a copy button. */
  copyable?: boolean;
  /** A short qualifier shown after the value, e.g. "inferred" or "check digit invalid". */
  note?: string;
  /** The zone a time is in, when it is not the device's: "London time". Shown under the value. */
  zone?: string;
}

export type ActionKind =
  | 'join-wifi'
  | 'open-url'
  | 'add-contact'
  | 'add-event'
  | 'call'
  | 'send-sms'
  | 'send-email'
  | 'open-map'
  | 'add-otp';

/** The type's main action (DESIGN.md, Detail 3 and the result card). */
export interface PrimaryAction {
  kind: ActionKind;
  /** Detail-screen label, e.g. "Join this network". */
  label: string;
  /** Result-card label, e.g. "Join". */
  short: string;
  /** The URI or text the action opens or uses, when there is one. */
  target?: string;
}

export interface ParsedContent {
  type: ParsedType;
  /** Detail label for this content, e.g. "Wi-Fi network", "Boarding pass". */
  label: string;
  fields: ParsedField[];
  /** Highlight spans over the original text. */
  spans: Span[];
  primaryAction?: PrimaryAction;
}

/** Content type as zxing reports it ('Text', 'GS1'…) or as stored on a Code ('text', 'gs1'…). */
export type AnyContentType = string;

export interface ParseInput {
  text: string;
  bytes?: Uint8Array;
  contentType?: AnyContentType;
  /** Canonical format id from the registry, when known. */
  format?: string;
  /** AIM symbology identifier, e.g. "]C1". */
  symbologyIdentifier?: string;
  /** Reference time for relative dates (GS1 century window, boarding-pass years). */
  now?: Date;
}
