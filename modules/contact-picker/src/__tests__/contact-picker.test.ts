import { parseVCard } from '../../../../src/core/parsers/contact';
import { androidContactToVCard, type ContactRow } from '../androidContact';
import { ContactPickerError, toContactPickerError } from '../types';
import { webContactToVCard } from '../webContact';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../app.plugin.js') as {
  limitReadContacts: (manifest: { manifest: Record<string, unknown> }) => {
    manifest: Record<string, unknown>;
  };
};

const row = (kind: string, columns: Partial<ContactRow>): ContactRow => ({
  display_name: 'Dr. Ana Lima',
  is_super_primary: '0',
  ...columns,
  mimetype: `vnd.android.cursor.item/${kind}`,
});

/** As Google Contacts stores it, linked with the same person from a second account. */
const ANA: ContactRow[] = [
  row('phone_v2', { data1: '+1 415-555-0132', data2: '3', data4: '+14155550132' }),
  row('phone_v2', { data1: '(415) 555-0199', data2: '2', is_super_primary: '1' }),
  row('phone_v2', { data1: '+14155550132', data2: '3' }),
  row('name', { data1: 'ana', data2: 'ana' }),
  row('name', { data1: 'Dr. Ana Lima', data2: 'Ana', data3: 'Lima', data4: 'Dr.' }),
  row('email_v2', { data1: 'ana@ferrybuilding.example', data2: '2' }),
  row('email_v2', { data1: 'Ana@FerryBuilding.example', data2: '3' }),
  row('organization', { data1: 'Ferry Building, Inc.', data4: 'Director', data5: 'Events' }),
  row('postal-address_v2', {
    data1: '1 Ferry Building\nSuite 200\nSan Francisco, CA 94111',
    data2: '2',
    data4: '1 Ferry Building\nSuite 200',
    data7: 'San Francisco',
    data8: 'CA',
    data9: '94111',
  }),
  row('website', { data1: 'https://ferrybuilding.example', data2: '5' }),
  row('contact_event', { data1: '2015-06-01', data2: '1' }),
  row('contact_event', { data1: '--04-15', data2: '3' }),
];

describe('androidContactToVCard', () => {
  it('writes every field, the default number first, and each number and address once', () => {
    const { data } = parseVCard(androidContactToVCard(ANA)!)!;
    expect(data).toMatchObject({
      name: 'Dr. Ana Lima',
      givenName: 'Ana',
      familyName: 'Lima',
      prefix: 'Dr.',
      org: 'Ferry Building, Inc., Events',
      orgParts: ['Ferry Building, Inc.', 'Events'],
      title: 'Director',
      phones: [
        { value: '(415) 555-0199', type: 'mobile' },
        { value: '+1 415-555-0132', type: 'work' },
      ],
      emails: [{ value: 'ana@ferrybuilding.example', type: 'work' }],
      urls: ['https://ferrybuilding.example'],
      birthdayDate: { month: 4, day: 15 },
      note: '',
    });
    expect(data.addresses).toEqual([
      expect.objectContaining({
        value: '1 Ferry Building, Suite 200, San Francisco, CA, 94111',
        type: 'work',
        parts: expect.objectContaining({ city: 'San Francisco', postcode: '94111' }),
      }),
    ]);
  });

  it('keeps an address that has no parts, and a contact that is only a number', () => {
    const vcard = androidContactToVCard([
      row('phone_v2', { display_name: '*611', data1: '*611', data2: '7' }),
      row('postal-address_v2', { data1: '東京都千代田区丸の内1丁目', data2: '1' }),
    ])!;
    const { data } = parseVCard(vcard)!;
    expect(data.name).toBe('*611');
    expect(data.phones).toEqual([expect.objectContaining({ value: '*611' })]);
    expect(data.addresses[0].value).toBe('東京都千代田区丸の内1丁目');
  });

  it('makes nothing from nothing', () => {
    expect(androidContactToVCard([])).toBeNull();
  });
});

describe('webContactToVCard', () => {
  it('takes the first name and everything else', () => {
    const vcard = webContactToVCard({
      name: ['Ana Lima', 'Ana'],
      tel: ['+1 415-555-0132', '+1 415-555-0132', '(415) 555-0199'],
      email: ['ana@ferrybuilding.example'],
      address: [
        {
          addressLine: ['1 Ferry Building'],
          city: 'San Francisco',
          region: 'CA',
          postalCode: '94111',
          country: 'US',
        },
      ],
    })!;
    const { data } = parseVCard(vcard)!;
    expect(data.name).toBe('Ana Lima');
    expect(data.phones.map((p) => p.value)).toEqual(['+1 415-555-0132', '(415) 555-0199']);
    expect(data.addresses[0].value).toBe('1 Ferry Building, San Francisco, CA, 94111, US');
  });

  it('makes nothing from an empty contact', () => {
    expect(webContactToVCard({ name: [], tel: [] })).toBeNull();
  });
});

describe('Contact picker config plugin', () => {
  const read = { 'android:name': 'android.permission.READ_CONTACTS' };
  const limited = { $: { ...read, 'android:maxSdkVersion': '36' } };

  it('keeps READ_CONTACTS off Android 17, whoever added it', () => {
    const added = plugin.limitReadContacts({
      manifest: { 'uses-permission': [{ $: { ...read } }] },
    });
    expect(added.manifest['uses-permission']).toEqual([limited]);
    const missing = plugin.limitReadContacts({ manifest: { 'uses-permission': [] } });
    expect(missing.manifest['uses-permission']).toEqual([limited]);
  });
});

describe('toContactPickerError', () => {
  it('maps native codes', () => {
    const denied = toContactPickerError({ code: 'ERR_CONTACT_PICKER_DENIED', message: 'no' });
    expect(denied).toBeInstanceOf(ContactPickerError);
    expect(denied.code).toBe('denied');
    expect(toContactPickerError(new Error('boom')).code).toBe('failed');
  });
});
