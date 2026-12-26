// The rows of one contact in Android's contacts provider (ContactsContract.Data), as a vCard.
import { type ContactData, encodeVCard } from '../../../src/core/parsers/contact';

/** What a column means depends on the row's MIME type (ContactsContract.CommonDataKinds). */
export interface ContactRow {
  mimetype: string;
  display_name?: string | null;
  /** 1 for the number or address the person made the contact's default. */
  is_super_primary?: string | null;
  data1?: string | null;
  data2?: string | null;
  data3?: string | null;
  data4?: string | null;
  data5?: string | null;
  data6?: string | null;
  data7?: string | null;
  data8?: string | null;
  data9?: string | null;
  data10?: string | null;
}

const ITEM = 'vnd.android.cursor.item/';
const HOME_OR_WORK: Record<string, string> = { 1: 'home', 2: 'work' };
const PHONE_TYPES: Record<string, string> = {
  1: 'home',
  2: 'mobile',
  3: 'work',
  4: 'fax',
  5: 'fax',
  6: 'pager',
  12: 'main',
  13: 'fax',
  17: 'mobile',
  18: 'pager',
};
const BIRTHDAY = '3';

const text = (value: string | null | undefined) => (value ?? '').trim();
const oneLine = (value: string | null | undefined) =>
  text(value)
    .split(/\s*\n\s*/)
    .filter((line) => line !== '')
    .join(', ');

/** A contact linked from several accounts has the same number or address once for each. */
function unique<T extends { value: string }>(values: T[], key: (value: string) => string): T[] {
  const seen = new Set<string>();
  return values.filter(({ value }) => {
    const k = key(value);
    if (k === '' || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const lower = (value: string) => value.toLowerCase();
const dialled = (value: string) => value.replace(/[^\d+*#]/g, '') || value;

function address(row: ContactRow): ContactData['addresses'][number] {
  const type = HOME_OR_WORK[text(row.data2)] ?? '';
  const parts = {
    poBox: oneLine(row.data5),
    extended: oneLine(row.data6),
    street: oneLine(row.data4),
    city: oneLine(row.data7),
    region: oneLine(row.data8),
    postcode: oneLine(row.data9),
    country: oneLine(row.data10),
  };
  const value = Object.values(parts)
    .filter((part) => part !== '')
    .join(', ');
  // An address typed as one text has no parts.
  return value === '' ? { value: oneLine(row.data1), type } : { value, type, parts };
}

function birthday(row: ContactRow | undefined): Partial<ContactData> {
  const value = text(row?.data1);
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  if (!m) return value === '' ? {} : { birthday: value };
  const year = m[1] === '-' ? {} : { year: Number(m[1]) };
  return { birthdayDate: { ...year, month: Number(m[2]), day: Number(m[3]) } };
}

/** Null when there is nothing in the rows to put in a contact. */
export function androidContactToVCard(rows: readonly ContactRow[]): string | null {
  const of = (kind: string) =>
    rows
      .filter((row) => row.mimetype === ITEM + kind)
      .sort((a, b) => Number(b.is_super_primary ?? 0) - Number(a.is_super_primary ?? 0));
  const shown = text(rows.find((row) => text(row.display_name))?.display_name);
  const names = of('name');
  const name = names.find((row) => text(row.data1) === shown) ?? names[0];
  const work = of('organization').find((row) => text(row.data1) || text(row.data4));
  const org = [text(work?.data1), text(work?.data5)].filter((part) => part !== '');

  const contact: Partial<ContactData> = {
    name: shown || text(name?.data1),
    givenName: text(name?.data2),
    familyName: text(name?.data3),
    prefix: text(name?.data4),
    middleName: text(name?.data5),
    suffix: text(name?.data6),
    org: org.join(', '),
    ...(org.length > 1 ? { orgParts: org } : {}),
    title: text(work?.data4),
    phones: unique(
      of('phone_v2').map((row) => ({
        value: text(row.data1),
        type: PHONE_TYPES[text(row.data2)] ?? '',
      })),
      dialled
    ),
    emails: unique(
      of('email_v2').map((row) => ({
        value: text(row.data1),
        type: HOME_OR_WORK[text(row.data2)] ?? '',
      })),
      lower
    ),
    addresses: unique(of('postal-address_v2').map(address), lower),
    urls: unique(
      of('website').map((row) => ({ value: text(row.data1) })),
      lower
    ).map(({ value }) => value),
    ...birthday(of('contact_event').find((row) => text(row.data2) === BIRTHDAY)),
  };
  const empty = !contact.name && !contact.org && !contact.phones?.length && !contact.emails?.length;
  return empty ? null : encodeVCard(contact);
}
