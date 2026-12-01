// Maps a parsed vCard or MECARD to the native new-contact form's fields (expo-contacts), and
// to a .vcf file for the web. Pure.
import type { CreateContactRecord, NewAddress } from 'expo-contacts';

import { type ContactData, encodeVCard, parseMecard, parseVCard } from '@/core/parsers/contact';

/** The parsed contact in a vCard or MECARD payload, or null. */
export function contactFromText(text: string): ContactData | null {
  return (parseVCard(text) ?? parseMecard(text))?.data ?? null;
}

// The parser's type names to expo-contacts labels (the same strings on iOS and Android).
const PHONE_LABELS: Record<string, string> = {
  mobile: 'mobile',
  work: 'work',
  home: 'home',
  fax: 'otherFax',
  pager: 'pager',
  main: 'main',
};

const OTHER_LABELS: Record<string, string> = { work: 'work', home: 'home' };

function label(map: Record<string, string>, type: string): { label?: string } {
  const value = map[type];
  return value ? { label: value } : {};
}

function optional<K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {};
}

function address(a: ContactData['addresses'][number]): NewAddress {
  const p = a.parts;
  if (!p) return { ...label(OTHER_LABELS, a.type), street: a.value };
  const street = [p.poBox, p.extended, p.street].filter((s) => s !== '').join('\n');
  return {
    ...label(OTHER_LABELS, a.type),
    ...optional('street', street),
    ...optional('city', p.city),
    ...optional('region', p.region),
    ...optional('postcode', p.postcode),
    ...optional('country', p.country),
  };
}

/** The fields to prefill in the native new-contact form. */
export function contactRecord(data: ContactData): CreateContactRecord {
  const hasStructuredName = data.givenName !== '' || data.familyName !== '';
  const record: CreateContactRecord = {
    // Without a structured name (FN or NICKNAME only), the display name goes in given name.
    ...(hasStructuredName
      ? { ...optional('givenName', data.givenName), ...optional('familyName', data.familyName) }
      : optional('givenName', data.name)),
    ...optional('middleName', data.middleName),
    ...optional('prefix', data.prefix),
    ...optional('suffix', data.suffix),
    ...optional('company', data.org),
    ...optional('jobTitle', data.title),
    ...optional('note', data.note),
  };
  if (data.phones.length) {
    record.phones = data.phones.map((p) => ({ ...label(PHONE_LABELS, p.type), number: p.value }));
  }
  if (data.emails.length) {
    record.emails = data.emails.map((e) => ({ ...label(OTHER_LABELS, e.type), address: e.value }));
  }
  if (data.addresses.length) record.addresses = data.addresses.map(address);
  if (data.urls.length) record.urlAddresses = data.urls.map((url) => ({ url }));
  if (data.birthdayDate) record.birthday = { ...data.birthdayDate };
  return record;
}

/** A file name from a display name, without characters file systems reject. */
export function fileName(name: string, fallback: string, extension: string): string {
  const safe = Array.from(name)
    .filter((ch) => ch.charCodeAt(0) >= 0x20 && !'\\/:*?"<>|'.includes(ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${safe || fallback}.${extension}`;
}

/** A .vcf for the payload: a vCard as scanned, or a MECARD rewritten as a vCard 3.0. */
export function vcfFile(text: string): { name: string; contents: string } | null {
  const vcard = parseVCard(text);
  if (vcard) return { name: fileName(vcard.data.name, 'Contact', 'vcf'), contents: text };
  const mecard = parseMecard(text);
  if (!mecard) return null;
  return {
    name: fileName(mecard.data.name, 'Contact', 'vcf'),
    contents: encodeVCard(mecard.data),
  };
}
