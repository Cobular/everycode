export type ContactValueKind = 'phone' | 'email';

/** `off`: denied, and the system won't ask again. `ask`: it will. */
export type ContactsAccess = 'granted' | 'ask' | 'off';

/** `denied`: Contacts access, which only a whole contact on Android 16 and older needs. */
export type ContactPickerErrorCode = 'denied' | 'busy' | 'failed';

export class ContactPickerError extends Error {
  readonly code: ContactPickerErrorCode;
  constructor(code: ContactPickerErrorCode, message: string) {
    super(message);
    this.name = 'ContactPickerError';
    this.code = code;
  }
}

const NATIVE_CODES: Record<string, ContactPickerErrorCode> = {
  ERR_CONTACT_PICKER_DENIED: 'denied',
  ERR_CONTACT_PICKER_BUSY: 'busy',
  ERR_CONTACT_PICKER_FAILED: 'failed',
};

/** Turns a native rejection into a ContactPickerError. */
export function toContactPickerError(error: unknown): ContactPickerError {
  if (error instanceof ContactPickerError) return error;
  const native = error as { code?: unknown; message?: unknown } | null;
  const code = typeof native?.code === 'string' ? NATIVE_CODES[native.code] : undefined;
  const message = typeof native?.message === 'string' ? native.message : String(error);
  return new ContactPickerError(code ?? 'failed', message);
}
