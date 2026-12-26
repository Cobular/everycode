// "Choose a contact" (DESIGN.md, "Editor" › "Picker row"): fills a contact, or adds one of its
// numbers or addresses to a Phone, Message or Email code.
import {
  canPickContacts,
  contactsAccess,
  ContactPickerError,
  pickContact,
  pickContactValue,
} from '../../modules/contact-picker';
import { addPickedValue, type DataType, type EditorState, importPayload } from '@/core';
import { useEffect, useEffectEvent } from 'react';

import { onContactFileDropped, pickContactFile } from './contactFile';
import { type PickerAccess, type PickerState, usePicker } from './usePicker';

type Row = { state: PickerState; onPress(): void };

const access: PickerAccess = { status: contactsAccess };

const VALUE_TYPES: readonly DataType[] = ['phone', 'message', 'email'];

/** The rows to show: the contact picker, and a contact file where that is the only way. */
export function useContactPicker(
  type: DataType,
  update: (fn: (s: EditorState) => EditorState) => void,
  onNotice: (message: string) => void
): { picker: Row | null; file: Row | null } {
  const whole = type === 'contact';
  const picker = usePicker(
    async () => {
      try {
        const picked = whole
          ? await pickContact()
          : await pickContactValue(type === 'email' ? 'email' : 'phone');
        if (picked) update((s) => (whole ? importPayload : addPickedValue)(s, picked));
      } catch (error) {
        if (error instanceof ContactPickerError && error.code === 'denied') return 'denied';
        onNotice('Can’t open Contacts');
      }
    },
    whole && canPickContacts ? access : undefined
  );

  const fill = async (vcard: Promise<string | null>) => {
    try {
      const text = await vcard;
      if (text) update((s) => importPayload(s, text));
    } catch {
      onNotice('Can’t read that file');
    }
  };
  const file = usePicker(() => fill(pickContactFile()));
  const showFile = whole && (!canPickContacts || picker.state === 'off');
  const dropped = useEffectEvent((vcard: Promise<string>) => void fill(vcard));
  useEffect(
    () => (showFile ? onContactFileDropped((vcard) => dropped(vcard)) : undefined),
    [showFile]
  );

  return {
    picker: canPickContacts && (whole || VALUE_TYPES.includes(type)) ? picker : null,
    file: showFile ? file : null,
  };
}
