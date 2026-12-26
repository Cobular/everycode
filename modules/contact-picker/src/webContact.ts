// What the browser's Contact Picker returns (https://w3c.github.io/contact-picker/), as a vCard.
import { type ContactData, encodeVCard } from '../../../src/core/parsers/contact';

export interface WebAddress {
  addressLine?: readonly string[];
  dependentLocality?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

/** Every property is a list, or missing when the browser doesn't have it. */
export interface WebContact {
  name?: string[];
  tel?: string[];
  email?: string[];
  address?: WebAddress[];
}

const clean = (values: readonly string[] | undefined) => [
  ...new Set((values ?? []).map((v) => v.trim()).filter((v) => v !== '')),
];

function address(a: WebAddress): ContactData['addresses'][number] {
  const parts = {
    poBox: '',
    extended: a.dependentLocality ?? '',
    street: clean(a.addressLine).join(', '),
    city: a.city ?? '',
    region: a.region ?? '',
    postcode: a.postalCode ?? '',
    country: a.country ?? '',
  };
  const value = Object.values(parts)
    .filter((part) => part !== '')
    .join(', ');
  return { value, type: '', parts };
}

export function webContactToVCard(contact: WebContact): string | null {
  const typed = (value: string) => ({ value, type: '' });
  const data = {
    name: clean(contact.name)[0] ?? '',
    phones: clean(contact.tel).map(typed),
    emails: clean(contact.email).map(typed),
    addresses: (contact.address ?? []).map(address).filter((a) => a.value !== ''),
  };
  const empty = data.name === '' && data.phones.length + data.emails.length === 0;
  return empty ? null : encodeVCard(data);
}
