import { FIELD_SPECS, newEditor, setErrorCorrection, setField, setFormat, setName } from '@/core';

import { fieldKeyboard, lacksReturn, nextField, typedFields } from './fieldEntry';
import { hasUnsavedChanges } from './unsaved';

const keyboard = (type: keyof typeof FIELD_SPECS, key: string, format = 'qr') =>
  fieldKeyboard(
    type,
    FIELD_SPECS[type].find((s) => s.key === key)!,
    format
  );

describe('fieldKeyboard', () => {
  it('never corrects a network name, a password or a serial number', () => {
    for (const props of [keyboard('wifi', 'ssid'), keyboard('wifi', 'password')]) {
      expect(props).toMatchObject({ autoCapitalize: 'none', autoCorrect: false });
    }
    expect(keyboard('gs1', 'serial')).toMatchObject({
      autoCapitalize: 'characters',
      autoCorrect: false,
    });
  });

  it('gives a product number the keys its format takes', () => {
    expect(keyboard('product', 'number', 'ean13').keyboardType).toBe('number-pad');
    // An ISBN has dashes and can end in X, which a number pad cannot type.
    expect(keyboard('product', 'number', 'isbn').keyboardType).toBe('numbers-and-punctuation');
    expect(keyboard('text', 'text', 'code39').autoCapitalize).toBe('characters');
  });

  it('knows the iOS keypads with no Return key', () => {
    expect(lacksReturn(keyboard('contact', 'phone'))).toBe(true);
    expect(lacksReturn(keyboard('location', 'latitude'))).toBe(true);
    expect(lacksReturn(keyboard('contact', 'email'))).toBe(false);
  });
});

describe('Return', () => {
  it('goes through the typed fields in order', () => {
    const gs1 = typedFields('gs1', true);
    expect(gs1).toEqual(['gtin', 'batch', 'serial', 'more']);
    expect(typedFields('gs1', false)).toContain('expiry');
    expect(nextField(gs1, 'gtin')).toBe('batch');
    expect(nextField(gs1, 'more')).toBeNull();
    expect(nextField(gs1, 'expiry')).toBeNull();
  });
});

describe('hasUnsavedChanges', () => {
  const wifi = newEditor('wifi');

  it('is false for a new code with nothing typed', () => {
    expect(hasUnsavedChanges(wifi, wifi)).toBe(false);
    expect(hasUnsavedChanges(wifi, setErrorCorrection(wifi, 'H'))).toBe(false);
    expect(hasUnsavedChanges(wifi, setField(wifi, 'hidden', true))).toBe(false);
  });

  it('counts a field that is not in the payload yet, and the name', () => {
    expect(hasUnsavedChanges(wifi, setField(wifi, 'password', 'correct horse'))).toBe(true);
    expect(hasUnsavedChanges(wifi, setName(wifi, 'Guest Wi-Fi'))).toBe(true);
  });

  it('counts the format and options of a saved code, and not a change put back', () => {
    const saved = { ...setField(wifi, 'ssid', 'Home'), mode: 'edit-created' as const };
    expect(hasUnsavedChanges(saved, setErrorCorrection(saved, 'H'))).toBe(true);
    expect(hasUnsavedChanges(saved, setFormat(saved, 'datamatrix'))).toBe(true);
    const back = setErrorCorrection(setErrorCorrection(saved, 'H'), saved.options.eclevel!);
    expect(hasUnsavedChanges(saved, back)).toBe(false);
  });
});
