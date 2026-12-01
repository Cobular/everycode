// Add for vCard and MECARD codes: the system's new-contact form, prefilled. The form saves
// the contact itself, so the app reads nothing from the address book.
import { Contact } from 'expo-contacts';

import { contactFromText, contactRecord } from './contactRecord';
import type { ActionResult } from './types';

export async function addContact(text: string): Promise<ActionResult> {
  const data = contactFromText(text);
  if (!data) return { kind: 'unsupported' };
  try {
    const created = await Contact.presentCreateForm(contactRecord(data));
    return created ? { kind: 'done', notice: 'Added to Contacts' } : { kind: 'cancelled' };
  } catch {
    return { kind: 'unsupported' };
  }
}
