import { contactFromText, contactRecord, fileName, vcfFile } from '../contactRecord';

const VCARD_30 = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'N:Doe;Jane;Q.;Dr.;PhD',
  'FN:Dr. Jane Q. Doe PhD',
  'ORG:Hollow Oak Bakery;Front of house',
  'TITLE:Head baker',
  'TEL;TYPE=CELL:+1 415 555 0100',
  'TEL;TYPE=WORK,VOICE:+1 415 555 0111',
  'TEL;TYPE=FAX:+1 415 555 0199',
  'item1.EMAIL;type=INTERNET;type=pref:jane@hollowoak.example',
  'EMAIL;TYPE=HOME:jane.doe@example.com',
  'ADR;TYPE=WORK:;Suite 5;1 Market St;San Francisco;CA;94105;USA',
  'URL:https://hollowoak.example',
  'NOTE:Ask for the\\nsourdough starter.',
  'BDAY:1990-04-01',
  'END:VCARD',
].join('\r\n');

describe('contactRecord', () => {
  it('maps a vCard 3.0 to the new-contact form', () => {
    expect(contactRecord(contactFromText(VCARD_30)!)).toEqual({
      givenName: 'Jane',
      familyName: 'Doe',
      middleName: 'Q.',
      prefix: 'Dr.',
      suffix: 'PhD',
      company: 'Hollow Oak Bakery, Front of house',
      jobTitle: 'Head baker',
      note: 'Ask for the\nsourdough starter.',
      phones: [
        { label: 'mobile', number: '+1 415 555 0100' },
        { label: 'work', number: '+1 415 555 0111' },
        { label: 'otherFax', number: '+1 415 555 0199' },
      ],
      emails: [
        { address: 'jane@hollowoak.example' },
        { label: 'home', address: 'jane.doe@example.com' },
      ],
      addresses: [
        {
          label: 'work',
          street: 'Suite 5\n1 Market St',
          city: 'San Francisco',
          region: 'CA',
          postcode: '94105',
          country: 'USA',
        },
      ],
      urlAddresses: [{ url: 'https://hollowoak.example' }],
      birthday: { year: 1990, month: 4, day: 1 },
    });
  });

  it('maps a vCard 4.0 with a tel: URI and a birthday without a year', () => {
    const text = [
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Ana Lima',
      'N:Lima;Ana;;;',
      'TEL;VALUE=uri;TYPE="cell,voice":tel:+55-11-5555-0199',
      'BDAY:--0415',
      'END:VCARD',
    ].join('\r\n');
    expect(contactRecord(contactFromText(text)!)).toEqual({
      givenName: 'Ana',
      familyName: 'Lima',
      phones: [{ label: 'mobile', number: '+55-11-5555-0199' }],
      birthday: { month: 4, day: 15 },
    });
  });

  it('maps a MECARD, splitting its comma-separated address', () => {
    const text =
      'MECARD:N:Doe,Jane;TEL:+15555550100;EMAIL:jane@example.com;URL:https\\://example.com;ADR:,,1 Market St,San Francisco,CA,94105,USA;BDAY:19900401;NOTE:Front desk\\; ask;;';
    expect(contactRecord(contactFromText(text)!)).toEqual({
      givenName: 'Jane',
      familyName: 'Doe',
      note: 'Front desk; ask',
      phones: [{ number: '+15555550100' }],
      emails: [{ address: 'jane@example.com' }],
      addresses: [
        {
          street: '1 Market St',
          city: 'San Francisco',
          region: 'CA',
          postcode: '94105',
          country: 'USA',
        },
      ],
      urlAddresses: [{ url: 'https://example.com' }],
      birthday: { year: 1990, month: 4, day: 1 },
    });
  });

  it('puts a lone display name in the given name', () => {
    expect(contactRecord(contactFromText('MECARD:NICKNAME:Jo;ORG:Acme;;')!)).toEqual({
      givenName: 'Jo',
      company: 'Acme',
    });
    expect(contactFromText('https://example.com')).toBeNull();
  });
});

describe('vcfFile', () => {
  it('keeps a vCard as scanned', () => {
    expect(vcfFile(VCARD_30)).toEqual({ name: 'Dr. Jane Q. Doe PhD.vcf', contents: VCARD_30 });
  });

  it('rewrites a MECARD as a vCard 3.0', () => {
    const file = vcfFile('MECARD:N:Doe,Jane;TEL:+15555550100;EMAIL:jane@example.com;;');
    expect(file?.name).toBe('Jane Doe.vcf');
    expect(file?.contents).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Doe;Jane;;;',
        'FN:Jane Doe',
        'TEL:+15555550100',
        'EMAIL:jane@example.com',
        'END:VCARD',
      ].join('\r\n')
    );
    expect(vcfFile('hello')).toBeNull();
  });

  it('makes safe file names', () => {
    expect(fileName('A/B: "C"?\n', 'Contact', 'vcf')).toBe('AB C.vcf');
    expect(fileName('  ', 'Contact', 'vcf')).toBe('Contact.vcf');
  });
});
