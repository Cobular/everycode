// The browser's Contact Picker: Chrome on Android. Other browsers have none.
import {
  type ContactsAccess,
  type ContactValueKind,
  ContactPickerError,
  toContactPickerError,
} from './src/types';
import { type WebContact, webContactToVCard } from './src/webContact';

export {
  ContactPickerError,
  type ContactPickerErrorCode,
  type ContactsAccess,
  type ContactValueKind,
  toContactPickerError,
} from './src/types';

type Property = keyof WebContact;

interface ContactsManager {
  getProperties(): Promise<string[]>;
  select(properties: Property[], options?: { multiple?: boolean }): Promise<WebContact[]>;
}

const manager = (): ContactsManager | undefined =>
  typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { contacts?: ContactsManager }).contacts;

export const canPickContacts = typeof manager()?.select === 'function';

/** The picker itself is the question. */
export async function contactsAccess(): Promise<ContactsAccess> {
  return 'granted';
}

async function select(wanted: Property[]): Promise<WebContact | null> {
  const contacts = manager();
  if (!contacts) return null;
  try {
    // Asking for a property the browser doesn't have is an error.
    const known = await contacts.getProperties();
    const [picked] = await contacts.select(wanted.filter((p) => known.includes(p)));
    return picked ?? null;
  } catch (error) {
    if ((error as Error | null)?.name === 'InvalidStateError') {
      throw new ContactPickerError('busy', 'Another contact picker is open');
    }
    throw toContactPickerError(error);
  }
}

export async function pickContact(): Promise<string | null> {
  const picked = await select(['name', 'tel', 'email', 'address']);
  return picked && webContactToVCard(picked);
}

/** The browser hands over all of the contact's numbers or addresses: the first is its default. */
export async function pickContactValue(kind: ContactValueKind): Promise<string | null> {
  const picked = await select([kind === 'phone' ? 'tel' : 'email']);
  const values = (kind === 'phone' ? picked?.tel : picked?.email) ?? [];
  return values.find((value) => value.trim() !== '') ?? null;
}
