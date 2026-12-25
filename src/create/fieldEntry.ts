// How each Editor field is typed (DESIGN.md, "Editor"): its keyboard, capitals, autofill and
// placeholder, and where Return goes. Pure, so it can be tested without drawing a form.
import { Platform, type TextInputProps } from 'react-native';

import { type DataType, FIELD_SPECS, type FieldSpec, payloadEntry } from '@/core';

/** Codes and keys are typed as they are: no capitals, corrections or suggestions. */
const VERBATIM: Partial<TextInputProps> = {
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
};
const CAPITALS: Partial<TextInputProps> = { ...VERBATIM, autoCapitalize: 'characters' };

/** The keyboard for text that goes into the code as typed: the characters its format takes. */
export function payloadKeyboard(format: string): Partial<TextInputProps> {
  switch (payloadEntry(format)) {
    case 'digits':
      return { ...VERBATIM, keyboardType: 'number-pad' };
    case 'digits-dashes':
      return { ...CAPITALS, keyboardType: 'numbers-and-punctuation' };
    case 'capitals':
      return CAPITALS;
    case 'text':
      return {};
  }
}

const BY_KIND: Record<FieldSpec['kind'], Partial<TextInputProps>> = {
  text: {},
  multiline: {},
  toggle: {},
  choice: {},
  url: { ...VERBATIM, keyboardType: 'url', placeholder: 'example.com' },
  email: { ...VERBATIM, keyboardType: 'email-address', placeholder: 'name@example.com' },
  phone: { ...VERBATIM, keyboardType: 'phone-pad' },
  // `numeric` has a minus key on Android. iOS's and the web's pads don't: see `toggleSign`.
  number: {
    ...VERBATIM,
    keyboardType: Platform.OS === 'android' ? 'numeric' : 'decimal-pad',
    placeholder: '0.0',
  },
  digits: { ...VERBATIM, keyboardType: 'number-pad' },
  yymmdd: { ...VERBATIM, keyboardType: 'number-pad', placeholder: 'YYMMDD' },
  datetime: { ...VERBATIM, keyboardType: 'number-pad' },
  hex: { ...CAPITALS, placeholder: '48 65 6C 6C 6F' },
  secret: VERBATIM,
};

/** What a field's kind alone does not say. */
const BY_FIELD: Partial<Record<`${DataType}.${string}`, Partial<TextInputProps>>> = {
  'wifi.ssid': VERBATIM,
  'contact.givenName': { autoCapitalize: 'words', autoCorrect: false, autoComplete: 'given-name' },
  'contact.familyName': {
    autoCapitalize: 'words',
    autoCorrect: false,
    autoComplete: 'family-name',
  },
  'contact.org': { autoCapitalize: 'words', autoComplete: 'organization' },
  'contact.title': { autoCapitalize: 'words', autoComplete: 'organization-title' },
  'contact.phone': { autoComplete: 'tel' },
  'contact.email': { autoComplete: 'email' },
  'contact.url': { autoComplete: 'url' },
  'contact.address': { autoCapitalize: 'words', autoComplete: 'street-address' },
  'event.location': { autoCapitalize: 'words' },
  'location.query': { autoCapitalize: 'words' },
  'gs1.batch': CAPITALS,
  'gs1.serial': CAPITALS,
  'gs1.more': { ...CAPITALS, placeholder: '(3103)001250' },
};

/** Types whose one field is the payload itself, so the form shows it once. */
const FIELD_IS_PAYLOAD: ReadonlySet<DataType> = new Set(['text', 'product', 'bytes']);
export const fieldIsPayload = (type: DataType) => FIELD_IS_PAYLOAD.has(type);

/** One field needs no label of its own: the section header names it. */
export const isOnlyField = (type: DataType) => FIELD_SPECS[type].length === 1;

export function fieldKeyboard(
  type: DataType,
  spec: FieldSpec,
  format: string
): Partial<TextInputProps> {
  const own = { ...BY_KIND[spec.kind], ...BY_FIELD[`${type}.${spec.key}`] };
  if (type === 'product' || type === 'text') return { ...own, ...payloadKeyboard(format) };
  return own;
}

/** iOS keypads have no Return key, so their fields get Next or Done above the keyboard. */
const NO_RETURN: ReadonlySet<TextInputProps['keyboardType']> = new Set([
  'number-pad',
  'decimal-pad',
  'phone-pad',
]);
export const lacksReturn = (props: Partial<TextInputProps>) =>
  Platform.OS === 'ios' && NO_RETURN.has(props.keyboardType);

/**
 * The fields Return walks through, in order. Dates are picked, not typed, except on the web.
 * (A GS1 date in a text field, because it isn't one the picker can read, is passed over.)
 */
export function typedFields(type: DataType, datesArePicked: boolean): string[] {
  return FIELD_SPECS[type]
    .filter(({ kind }) => {
      if (kind === 'toggle' || kind === 'choice') return false;
      return !(datesArePicked && (kind === 'datetime' || kind === 'yymmdd'));
    })
    .map((spec) => spec.key);
}

/** The field after this one, or null at the end, where Return is Done. */
export function nextField(fields: readonly string[], key: string): string | null {
  const at = fields.indexOf(key);
  return at < 0 ? null : (fields[at + 1] ?? null);
}
