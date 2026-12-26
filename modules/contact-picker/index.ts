// The system's contact picker: one contact as a vCard, or one of its numbers or addresses. iOS and
// Android 17 hand over only what the person picks. The web build uses index.web.ts.
import { type NativeModule, requireOptionalNativeModule } from 'expo';

import { androidContactToVCard, type ContactRow } from './src/androidContact';
import { type ContactsAccess, type ContactValueKind, toContactPickerError } from './src/types';

export {
  ContactPickerError,
  type ContactPickerErrorCode,
  type ContactsAccess,
  type ContactValueKind,
  toContactPickerError,
} from './src/types';

declare class ContactPickerNativeModule extends NativeModule {
  /** iOS writes the vCard itself. */
  pickContact(): Promise<string | ContactRow[] | null>;
  pickContactValue(kind: ContactValueKind): Promise<string | null>;
  /** Android only. */
  getAccess?(): Promise<{ granted: boolean; status?: string; canAskAgain?: boolean }>;
}

// Optional, so a build without the module (an older dev client) has no picker instead of crashing.
const Picker = requireOptionalNativeModule<ContactPickerNativeModule>('EverycodeContactPicker');

export const canPickContacts = Picker !== null;

/** Whether `pickContact` can read what is picked. Never asks. Picking one value needs no access. */
export async function contactsAccess(): Promise<ContactsAccess> {
  if (!Picker?.getAccess) return 'granted';
  const { granted, status, canAskAgain } = await Picker.getAccess();
  if (granted) return 'granted';
  return status === 'denied' && !canAskAgain ? 'off' : 'ask';
}

/**
 * The picked contact as a vCard, without its photo and note; null when nothing was picked. Android
 * 16 and older ask for Contacts access once it is picked. Rejects with a ContactPickerError.
 */
export async function pickContact(): Promise<string | null> {
  if (!Picker) return null;
  try {
    const picked = await Picker.pickContact();
    return Array.isArray(picked) ? androidContactToVCard(picked) : picked;
  } catch (error) {
    throw toContactPickerError(error);
  }
}

/** One number or email address, as Contacts shows it; null when nothing was picked. */
export async function pickContactValue(kind: ContactValueKind): Promise<string | null> {
  if (!Picker) return null;
  try {
    return await Picker.pickContactValue(kind);
  } catch (error) {
    throw toContactPickerError(error);
  }
}
