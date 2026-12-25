/**
 * Small URI-style payloads: tel:, geo:, sms:/SMSTO:/MMSTO:, mailto:/MATMSG: and otpauth://.
 */
import type { ParsedContent } from './types';
import { Fields, percentDecode, queryPairs, Spans, terminatorStart } from './util';

// ---------------------------------------------------------------------------------------------
// tel:

export function telContent(text: string): ParsedContent | null {
  const m = /^tel:([+0-9()\-.\s*#pw,;=a-z]+)$/i.exec(text);
  if (!m) return null;
  const number = percentDecode(m[1]).split(';')[0];
  if (!/[0-9]/.test(number)) return null;
  return {
    type: 'tel',
    label: 'Phone number',
    fields: new Fields().add('number', 'Phone', number, { copyable: true }).list,
    spans: new Spans().key(0, 4).value(4, text.length).list,
    primaryAction: { kind: 'call', label: 'Call', short: 'Call', target: `tel:${number}` },
  };
}

export function encodeTel(number: string): string {
  return `tel:${number.replace(/\s/g, '')}`;
}

// ---------------------------------------------------------------------------------------------
// geo: (RFC 5870, plus the common "?q=" query used by Android)

export interface GeoData {
  latitude: number;
  longitude: number;
  altitude?: number;
  uncertainty?: number;
  query?: string;
}

export function parseGeo(text: string): { data: GeoData; spans: Spans } | null {
  const m =
    /^geo:(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?:,(-?\d+(?:\.\d+)?))?((?:;[^?;]*)*)(?:\?(.*))?$/i.exec(
      text
    );
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const data: GeoData = { latitude, longitude };
  if (m[3] !== undefined) data.altitude = Number(m[3]);
  const u = /;u=([0-9.]+)/i.exec(m[4] ?? '');
  if (u) data.uncertainty = Number(u[1]);
  const spans = new Spans().key(0, 4);
  const pathEnd = text.indexOf('?') < 0 ? text.length : text.indexOf('?');
  spans.value(4, pathEnd);
  if (m[5] !== undefined) {
    spans.punct(pathEnd, pathEnd + 1);
    for (const p of queryPairs(m[5], pathEnd + 1)) {
      spans.key(p.keyStart, p.valueStart).value(p.valueStart, p.end);
      if (p.key === 'q') data.query = p.value;
    }
  }
  return { data, spans };
}

export function formatCoordinates(lat: number, lon: number): string {
  return `${Number(lat.toFixed(6))}, ${Number(lon.toFixed(6))}`;
}

export function geoContent(text: string): ParsedContent | null {
  const parsed = parseGeo(text);
  if (!parsed) return null;
  const { data } = parsed;
  const fields = new Fields()
    .add('place', 'Place', data.query, { copyable: true })
    .add('coordinates', 'Coordinates', formatCoordinates(data.latitude, data.longitude), {
      copyable: true,
    })
    .add('altitude', 'Altitude', data.altitude !== undefined ? `${data.altitude} m` : undefined)
    .add(
      'uncertainty',
      'Uncertainty',
      data.uncertainty !== undefined ? `${data.uncertainty} m` : undefined
    );
  return {
    type: 'geo',
    label: 'Location',
    fields: fields.list,
    spans: parsed.spans.list,
    primaryAction: { kind: 'open-map', label: 'Open in Maps', short: 'Map', target: text },
  };
}

export function encodeGeo(data: GeoData): string {
  let s = `geo:${data.latitude},${data.longitude}`;
  if (data.altitude !== undefined) s += `,${data.altitude}`;
  if (data.uncertainty !== undefined) s += `;u=${data.uncertainty}`;
  if (data.query) s += `?q=${encodeURIComponent(data.query)}`;
  return s;
}

// ---------------------------------------------------------------------------------------------
// sms: (RFC 5724) and SMSTO:/MMSTO: (ZXing)

export interface SmsData {
  recipients: string[];
  body: string;
}

export function parseSms(text: string): { data: SmsData; spans: Spans } | null {
  const spans = new Spans();
  const zx = /^(SMSTO|MMSTO):([^:]*)(?::([\s\S]*))?$/i.exec(text);
  if (zx) {
    const p = zx[1].length + 1;
    spans.key(0, p).value(p, p + zx[2].length);
    if (zx[3] !== undefined) {
      spans.punct(p + zx[2].length, p + zx[2].length + 1).value(p + zx[2].length + 1, text.length);
    }
    return {
      data: { recipients: zx[2].split(',').filter((r) => r !== ''), body: zx[3] ?? '' },
      spans,
    };
  }
  const m = /^sms:([^?]*)(?:\?([\s\S]*))?$/i.exec(text);
  if (!m) return null;
  spans.key(0, 4).value(4, 4 + m[1].length);
  let body = '';
  if (m[2] !== undefined) {
    const q = 4 + m[1].length;
    spans.punct(q, q + 1);
    for (const p of queryPairs(m[2], q + 1)) {
      spans.key(p.keyStart, p.valueStart).value(p.valueStart, p.end);
      if (p.key.toLowerCase() === 'body') body = p.value;
    }
  }
  return {
    data: {
      recipients: percentDecode(m[1])
        .split(',')
        .filter((r) => r !== ''),
      body,
    },
    spans,
  };
}

export function smsContent(text: string): ParsedContent | null {
  const parsed = parseSms(text);
  if (!parsed) return null;
  const { data } = parsed;
  return {
    type: 'sms',
    label: 'Text message',
    fields: new Fields()
      .add('to', 'To', data.recipients.join(', '), { copyable: true })
      .add('body', 'Message', data.body, { copyable: true }).list,
    spans: parsed.spans.list,
    primaryAction: {
      kind: 'send-sms',
      label: 'Send message',
      short: 'Send',
      target: encodeSms(data),
    },
  };
}

export function encodeSms(data: SmsData): string {
  const to = data.recipients.join(',');
  return data.body ? `sms:${to}?body=${encodeURIComponent(data.body)}` : `sms:${to}`;
}

// ---------------------------------------------------------------------------------------------
// mailto: (RFC 6068) and MATMSG: (NTT DoCoMo)

export interface EmailData {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
}

const splitAddresses = (s: string) =>
  s
    .split(',')
    .map((a) => a.trim())
    .filter((a) => a !== '');

export function parseEmail(text: string): { data: EmailData; spans: Spans } | null {
  const data: EmailData = { to: [], cc: [], bcc: [], subject: '', body: '' };
  const spans = new Spans();
  if (/^MATMSG:/i.test(text)) {
    spans.key(0, 7);
    const re = /(TO|SUB|BODY):((?:\\.|[^;\\])*)(;?)/gi;
    re.lastIndex = 7;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const keyStart = m.index;
      const valueStart = keyStart + m[1].length + 1;
      spans.key(keyStart, valueStart).value(valueStart, valueStart + m[2].length);
      if (m[3]) spans.punct(valueStart + m[2].length, valueStart + m[2].length + 1);
      const value = m[2].replace(/\\(.)/g, '$1');
      const key = m[1].toUpperCase();
      if (key === 'TO') data.to.push(...splitAddresses(value));
      else if (key === 'SUB') data.subject = value;
      else data.body = value;
    }
    const tail = terminatorStart(text);
    if (tail >= 0) spans.punct(tail, text.length);
    return data.to.length || data.subject || data.body ? { data, spans } : null;
  }
  const m = /^mailto:([^?]*)(?:\?([\s\S]*))?$/i.exec(text);
  if (!m) return null;
  spans.key(0, 7).value(7, 7 + m[1].length);
  data.to = splitAddresses(percentDecode(m[1]));
  if (m[2] !== undefined) {
    const q = 7 + m[1].length;
    spans.punct(q, q + 1);
    for (const p of queryPairs(m[2], q + 1)) {
      spans.key(p.keyStart, p.valueStart).value(p.valueStart, p.end);
      const key = p.key.toLowerCase();
      if (key === 'to') data.to.push(...splitAddresses(p.value));
      else if (key === 'cc') data.cc.push(...splitAddresses(p.value));
      else if (key === 'bcc') data.bcc.push(...splitAddresses(p.value));
      else if (key === 'subject') data.subject = p.value;
      else if (key === 'body') data.body = p.value;
    }
  }
  return { data, spans };
}

/** A bare address, e.g. "jane@example.com". */
export function isEmailAddress(text: string): boolean {
  return /^[^\s@<>()[\]\\,;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(text);
}

export function emailContent(text: string): ParsedContent | null {
  const parsed = isEmailAddress(text)
    ? {
        data: { to: [text], cc: [], bcc: [], subject: '', body: '' },
        spans: new Spans().value(0, text.length),
      }
    : parseEmail(text);
  if (!parsed) return null;
  const { data } = parsed;
  return {
    type: 'email',
    label: 'Email',
    fields: new Fields()
      .add('to', 'To', data.to.join(', '), { copyable: true })
      .add('cc', 'Cc', data.cc.join(', '))
      .add('bcc', 'Bcc', data.bcc.join(', '))
      .add('subject', 'Subject', data.subject, { copyable: true })
      .add('body', 'Message', data.body, { copyable: true }).list,
    spans: parsed.spans.list,
    primaryAction: {
      kind: 'send-email',
      label: 'Write email',
      short: 'Email',
      target: encodeMailto(data),
    },
  };
}

export function encodeMailto(data: Partial<EmailData> & { to: string[] }): string {
  const q: string[] = [];
  if (data.cc?.length) q.push(`cc=${encodeURIComponent(data.cc.join(','))}`);
  if (data.bcc?.length) q.push(`bcc=${encodeURIComponent(data.bcc.join(','))}`);
  if (data.subject) q.push(`subject=${encodeURIComponent(data.subject)}`);
  if (data.body) q.push(`body=${encodeURIComponent(data.body)}`);
  return `mailto:${data.to.join(',')}${q.length ? `?${q.join('&')}` : ''}`;
}

// ---------------------------------------------------------------------------------------------
// otpauth:// (Google Authenticator key URI format)

export interface OtpData {
  type: 'totp' | 'hotp';
  issuer: string;
  account: string;
  secret: string;
  algorithm: string;
  digits: number;
  period?: number;
  counter?: number;
}

export function parseOtpauth(text: string): { data: OtpData; spans: Spans } | null {
  const m = /^otpauth:\/\/(totp|hotp)\/([^?]*)(?:\?(.*))?$/i.exec(text);
  if (!m) return null;
  const type = m[1].toLowerCase() as 'totp' | 'hotp';
  const label = percentDecode(m[2]);
  const colon = label.indexOf(':');
  const data: OtpData = {
    type,
    issuer: colon >= 0 ? label.slice(0, colon).trim() : '',
    account: colon >= 0 ? label.slice(colon + 1).trim() : label.trim(),
    secret: '',
    algorithm: 'SHA1',
    digits: 6,
    ...(type === 'totp' ? { period: 30 } : {}),
  };
  const spans = new Spans().key(0, 10 + m[1].length);
  spans.value(11 + m[1].length, 11 + m[1].length + m[2].length);
  if (m[3] !== undefined) {
    const q = 11 + m[1].length + m[2].length;
    spans.punct(q, q + 1);
    for (const p of queryPairs(m[3], q + 1)) {
      const key = p.key.toLowerCase();
      spans.key(p.keyStart, p.valueStart).value(p.valueStart, p.end, key === 'secret');
      if (key === 'secret') data.secret = p.value.replace(/\s/g, '').toUpperCase();
      else if (key === 'issuer') data.issuer = p.value;
      else if (key === 'algorithm') data.algorithm = p.value.toUpperCase();
      else if (key === 'digits') data.digits = Number(p.value) || 6;
      else if (key === 'period') data.period = Number(p.value) || 30;
      else if (key === 'counter') data.counter = Number(p.value) || 0;
    }
  }
  if (!data.secret) return null;
  return { data, spans };
}

export function otpauthContent(text: string): ParsedContent | null {
  const parsed = parseOtpauth(text);
  if (!parsed) return null;
  const { data } = parsed;
  return {
    type: 'otpauth',
    label: 'One-time password',
    fields: new Fields()
      .add('issuer', 'Issuer', data.issuer)
      .add('account', 'Account', data.account, { copyable: true })
      .add('secret', 'Secret', data.secret, { secret: true, copyable: true })
      .add('type', 'Type', data.type === 'totp' ? 'Time-based (TOTP)' : 'Counter-based (HOTP)')
      .add('algorithm', 'Algorithm', data.algorithm)
      .add('digits', 'Digits', String(data.digits))
      .add('period', 'Period', data.period !== undefined ? `${data.period} s` : undefined)
      .add('counter', 'Counter', data.counter !== undefined ? String(data.counter) : undefined)
      .list,
    spans: parsed.spans.list,
    primaryAction: {
      kind: 'add-otp',
      label: 'Add to authenticator',
      short: 'Add',
      target: text,
    },
  };
}
