import { aamvaContent, aamvaDate, parseAamva } from './aamva';
import { bcbpContent, bcbpFlightDate, parseBcbp, passengerDisplayName } from './bcbp';
import { encodeVCard, mecardContent, parseMecard, parseVCard, vcardContent } from './contact';
import { encodeVEvent, eventTimeIso, parseVEvent, veventContent } from './event';
import { bookNumberContent, parseBookNumber } from './isbn';
import { epcContent, formatQrReference, isQrIban, parseSwissQr, swissQrContent } from './payments';
import type { ParsedContent } from './types';

const values = (p: ParsedContent | null) =>
  Object.fromEntries((p?.fields ?? []).map((f) => [f.key, f.value]));
const NOW = new Date('2026-11-30T12:00:00Z');

describe('vCard', () => {
  it('reads vCard 2.1 with quoted-printable UTF-8', () => {
    const text = [
      'BEGIN:VCARD',
      'VERSION:2.1',
      'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=BCrgen;;;',
      'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BCrgen M=C3=BC=',
      'ller',
      'TEL;CELL:+49 170 1234567',
      'EMAIL;INTERNET:juergen@example.de',
      'END:VCARD',
    ].join('\r\n');
    const p = parseVCard(text);
    expect(p?.data).toMatchObject({
      version: '2.1',
      name: 'Jürgen Müller',
      familyName: 'Müller',
      phones: [{ value: '+49 170 1234567', type: 'mobile' }],
      emails: [{ value: 'juergen@example.de', type: '' }],
    });
  });

  it('reads vCard 3.0 with groups, folding, escapes and structured values', () => {
    const text = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Doe;Jane;Q.;Dr.;',
      'FN:Dr. Jane Q. Doe',
      'ORG:Hollow Oak Bakery;Front of house',
      'TITLE:Head baker',
      'TEL;TYPE=WORK,VOICE:+1 415 555 0100',
      'item1.EMAIL;type=INTERNET;type=pref:jane@hollowoak.example',
      'ADR;TYPE=WORK:;;1 Market St\\, Suite 5;San Francisco;CA;94105;USA',
      'URL:https://hollowoak.example',
      'NOTE:Ask for the\\nsourdough',
      '  starter.',
      'BDAY:1990-04-01',
      'END:VCARD',
    ].join('\n');
    const p = vcardContent(text);
    expect(values(p)).toEqual({
      name: 'Dr. Jane Q. Doe',
      org: 'Hollow Oak Bakery, Front of house',
      title: 'Head baker',
      phone1: '+1 415 555 0100',
      email1: 'jane@hollowoak.example',
      address1: '1 Market St, Suite 5, San Francisco, CA, 94105, USA',
      url1: 'https://hollowoak.example',
      birthday: '1 Apr 1990',
      note: 'Ask for the\nsourdough starter.',
    });
    expect(p?.fields.find((f) => f.key === 'phone1')?.label).toBe('Phone (work)');
    expect(p?.primaryAction?.label).toBe('Add to Contacts');
    const first = p!.spans.filter((s) => s.role === 'key').map((s) => text.slice(s.start, s.end));
    expect(first.slice(0, 3)).toEqual(['BEGIN', 'VERSION', 'N']);
  });

  it('reads vCard 4.0 tel: URIs and dates without a year', () => {
    const text = [
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Ana Lima',
      'N:Lima;Ana;;;',
      'TEL;VALUE=uri;TYPE="cell,voice":tel:+55-11-5555-0199',
      'EMAIL;TYPE=home:ana@example.br',
      'BDAY:--0415',
      'END:VCARD',
    ].join('\r\n');
    expect(values(vcardContent(text))).toMatchObject({
      name: 'Ana Lima',
      phone1: '+55-11-5555-0199',
      email1: 'ana@example.br',
      birthday: '15 Apr',
    });
  });

  it('builds the name from N when FN is missing, and round-trips', () => {
    expect(parseVCard('BEGIN:VCARD\nN:Sample;Michael;John;;\nEND:VCARD')?.data.name).toBe(
      'Michael John Sample'
    );
    const data = {
      givenName: 'Jane',
      familyName: 'Doe',
      org: 'Hollow Oak; Bakery',
      phones: [{ value: '+1 415 555 0100', type: 'mobile' }],
      emails: [{ value: 'jane@example.com', type: 'work' }],
      addresses: [{ value: '1 Market St, San Francisco', type: 'home' }],
      urls: ['https://example.com'],
      note: 'Two\nlines',
    };
    const parsed = parseVCard(encodeVCard(data))?.data;
    expect(parsed).toMatchObject({ ...data, name: 'Jane Doe', version: '3.0' });
    expect(parseVCard('hello')).toBeNull();
  });
});

describe('MECARD', () => {
  it('reads DoCoMo contacts', () => {
    const text =
      'MECARD:N:Doe,Jane;TEL:+15555550100;EMAIL:jane@example.com;URL:https\\://example.com;ADR:,,1 Market St,San Francisco,CA,94105,USA;BDAY:19900401;NOTE:Front desk\\; ask;;';
    const p = mecardContent(text);
    expect(values(p)).toEqual({
      name: 'Jane Doe',
      phone1: '+15555550100',
      email1: 'jane@example.com',
      address1: '1 Market St, San Francisco, CA, 94105, USA',
      url1: 'https://example.com',
      birthday: '1 Apr 1990',
      note: 'Front desk; ask',
    });
    expect(p?.type).toBe('mecard');
    expect(parseMecard('MECARD:NICKNAME:Jo;ORG:Acme;;')?.data).toMatchObject({
      name: 'Jo',
      org: 'Acme',
    });
    expect(parseMecard('MECARD:')).toBeNull();
  });
});

describe('vEvent', () => {
  it('reads a VCALENDAR event with TZID times and escapes', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'SUMMARY:Sourdough workshop',
      'DTSTART;TZID=Europe/London:20261205T100000',
      'DTEND;TZID=Europe/London:20261205T130000',
      'LOCATION:Hollow Oak Bakery\\, 1 Market St',
      'ORGANIZER;CN=Jane Doe:mailto:jane@example.com',
      'RRULE:FREQ=WEEKLY;COUNT=4',
      'DESCRIPTION:Bring an apron.\\nStarter provided.',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const content = veventContent(text)!;
    expect(content.fields.find((f) => f.key === 'start')?.zone).toBe('London time');
    expect(content.fields.find((f) => f.key === 'end')?.zone).toBe('London time');
    expect(values(content)).toEqual({
      summary: 'Sourdough workshop',
      start: 'Dec 5, 2026, 10:00 AM',
      end: 'Dec 5, 2026, 1:00 PM',
      location: 'Hollow Oak Bakery, 1 Market St',
      organizer: 'Jane Doe',
      recurrence: 'FREQ=WEEKLY;COUNT=4',
      description: 'Bring an apron.\nStarter provided.',
    });
  });

  it('reads UTC, floating and all-day times', () => {
    const utc = parseVEvent(
      'BEGIN:VEVENT\nSUMMARY:Launch call\nDTSTART:20261201T170000Z\nDTEND:20261201T173000Z\nURL:https://meet.example\nEND:VEVENT'
    );
    expect(utc?.data.start).toMatchObject({ hour: 17, zone: 'UTC', allDay: false });
    expect(
      values(veventContent('BEGIN:VEVENT\nSUMMARY:x\nDTSTART:20261201T170000Z\nEND:VEVENT')).start
    ).toBe('Dec 1, 2026, 9:00 AM');
    expect(eventTimeIso(utc!.data.start!)).toBe('2026-12-01T17:00:00Z');
    const allDay = parseVEvent(
      'BEGIN:VEVENT\nSUMMARY:Holiday\nDTSTART;VALUE=DATE:20261224\nEND:VEVENT'
    );
    expect(allDay?.data.start).toMatchObject({ allDay: true, day: 24 });
    expect(eventTimeIso(allDay!.data.start!)).toBe('2026-12-24');
    const floating = parseVEvent('BEGIN:VEVENT\nDTSTART:20261224T183000\nEND:VEVENT');
    expect(values(veventContent('BEGIN:VEVENT\nDTSTART:20261224T183000\nEND:VEVENT')).start).toBe(
      'Dec 24, 2026, 6:30 PM'
    );
    expect(floating?.data.start?.zone).toBeUndefined();
    expect(parseVEvent('BEGIN:VCALENDAR\nEND:VCALENDAR')).toBeNull();
  });

  it('round-trips through the encoder', () => {
    const data = {
      summary: 'Team lunch; Friday',
      start: {
        year: 2026,
        month: 12,
        day: 4,
        hour: 12,
        minute: 30,
        second: 0,
        zone: 'Europe/Zurich',
        allDay: false,
      },
      end: {
        year: 2026,
        month: 12,
        day: 4,
        hour: 14,
        minute: 0,
        second: 0,
        zone: 'UTC',
        allDay: false,
      },
      location: 'Zürich',
      description: 'Two\nlines',
      url: 'https://example.com',
    };
    expect(parseVEvent(encodeVEvent(data))?.data).toMatchObject(data);
    const allDay = { summary: 'Off', start: { year: 2026, month: 12, day: 25, allDay: true } };
    expect(parseVEvent(encodeVEvent(allDay))?.data.start).toEqual(allDay.start);
    const floating = { year: 2026, month: 1, day: 2, hour: 3, minute: 4, second: 5, allDay: false };
    expect(parseVEvent(encodeVEvent({ start: floating }))?.data.start).toEqual(floating);
  });
});

describe('IATA boarding pass', () => {
  // The mandatory-items example from the IATA BCBP Implementation Guide.
  const MANDATORY = 'M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100';

  it('reads the mandatory items', () => {
    const p = bcbpContent(MANDATORY, NOW);
    expect(values(p)).toEqual({
      passenger: 'Luc Desmarais',
      route: 'YUL → FRA',
      flight: 'AC 834',
      date: '22 Nov 2026',
      seat: '1A',
      class: 'J',
      pnr: 'ABC123',
      sequence: '25',
    });
    expect(p?.fields.find((f) => f.key === 'date')?.note).toBe('year inferred');
    expect(p?.label).toBe('Boarding pass');
  });

  it('reads conditional items, the issue year and a second leg', () => {
    const unique = '0WW6325BAC ';
    const repeated = `0142123456789${'00'}AC AC ${'ABC123456'.padEnd(16)} 2PC`;
    const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
    const conditional = `>6${hex(unique.length)}${unique}${hex(repeated.length)}${repeated}AC`;
    const leg2Repeated = `0142123456790${'00'}LH LH ${''.padEnd(16)} 1PC`;
    const leg2 = `ABC123 FRAMUCLH 2471 327Y023C0003 1${hex(leg2Repeated.length + 2)}${hex(leg2Repeated.length)}${leg2Repeated}`;
    const text = `M2DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 1${hex(conditional.length)}${conditional}${leg2}^160MEUCIQC`;
    const p = parseBcbp(text);
    expect(p?.data).toMatchObject({
      version: '6',
      issueDate: '6325',
      documentType: 'B',
      issuer: 'AC',
    });
    expect(p?.data.legs[0]).toMatchObject({
      airlineNumericCode: '014',
      documentSerial: '2123456789',
      frequentFlyerAirline: 'AC',
      frequentFlyerNumber: 'ABC123456',
      freeBaggage: '2PC',
    });
    expect(p?.data.legs[1]).toMatchObject({ from: 'FRA', to: 'MUC', carrier: 'LH', seat: '023C' });
    expect(p?.data.security).toBe('160MEUCIQC');
    const content = bcbpContent(text, NOW);
    expect(values(content)).toMatchObject({
      'leg1.route': 'YUL → FRA',
      'leg1.ticket': '0142123456789',
      'leg1.frequentFlyer': 'AC ABC123456',
      'leg2.route': 'FRA → MUC',
      'leg2.seat': '23C',
      'leg2.date': '23 Nov 2026',
    });
    expect(content?.fields.find((f) => f.key === 'leg1.date')?.note).toBe(
      'year inferred from issue date'
    );
  });

  it('works out the year of a day-of-year', () => {
    expect(bcbpFlightDate(5, NOW)).toEqual({ year: 2027, month: 1, day: 5 });
    expect(bcbpFlightDate(330, NOW)).toEqual({ year: 2026, month: 11, day: 26 });
    expect(bcbpFlightDate(10, NOW, '6360')).toEqual({ year: 2027, month: 1, day: 10 });
    expect(bcbpFlightDate(366, NOW, '6001')).toBeNull();
    expect(bcbpFlightDate(0, NOW)).toBeNull();
    expect(passengerDisplayName('SMITH/JOHN MR')).toBe('John Mr Smith');
  });

  it('rejects text that is not a boarding pass', () => {
    expect(parseBcbp('M1 too short')).toBeNull();
    expect(parseBcbp(MANDATORY.replace('YULFRA', 'yu1fra'))).toBeNull();
    expect(parseBcbp(MANDATORY.slice(0, 58) + 'ZZ')).toBeNull();
  });
});

describe('AAMVA driver licence', () => {
  // The DL/ID-2016 sample card from the AAMVA Card Design Standard (Annex D).
  const SAMPLE =
    '@\n\u001e\rANSI 636000090002DL00410278ZV03190008DLDAQT64235789\nDCSSAMPLE\nDDEN\nDACMICHAEL\nDDFN\nDADJOHN\nDDGN\nDCAD\nDCBK\nDCDPH\nDBD06062016\nDBB06061986\nDBA12102024\nDBC1\nDAU068 in\nDAYBRO\nDAG2300 WEST BROAD STREET\nDAIRICHMOND\nDAJVA\nDAK232690000  \nDCF2424244747474786102204\nDCGUSA\nDCK123456789\nDDAF\nDDB06062008\nDDC06062009\nDDD1\rZVZVA01\r';

  it('reads the sample card', () => {
    const p = aamvaContent(SAMPLE);
    expect(values(p)).toEqual({
      name: 'Michael John Sample',
      DAQ: 'T64235789',
      DBB: '6 Jun 1986',
      DBA: '10 Dec 2024',
      DBD: '6 Jun 2016',
      DBC: 'Male',
      DAU: '068 in',
      DAY: 'BRO',
      DCA: 'D',
      DCB: 'K',
      DCD: 'PH',
      address: '2300 WEST BROAD STREET, RICHMOND, VA 23269',
      DCG: 'USA',
      iin: '636000',
      DCF: '2424244747474786102204',
    });
    expect(p?.label).toBe("Driver's licence");
    expect(parseAamva(SAMPLE)?.data.version).toBe(9);
  });

  it('finds the subfile when the offset is wrong, and reads v1 names and Canadian dates', () => {
    const v1 =
      '@\n\u001e\rANSI 6360280101DL00000099DLDAQ1234567\nDAAMACDONALD,ANNE,M\nDBB19800215\nDCGCAN\r';
    const p = aamvaContent(v1);
    expect(values(p)).toMatchObject({ name: 'Anne M Macdonald', DBB: '15 Feb 1980' });
    expect(aamvaDate('19800215', 'CAN')).toBe('15 Feb 1980');
    expect(aamvaDate('1980', 'USA')).toBe('1980');
    expect(parseAamva('@\nnot a licence')).toBeNull();
  });
});

describe('ISBN, ISSN and ISMN', () => {
  it('reads book numbers in every printed and barcode form', () => {
    expect(values(bookNumberContent('9780306406157'))).toEqual({
      isbn13: '9780306406157',
      isbn10: '0306406152',
    });
    expect(parseBookNumber('ISBN 978-0-306-40615-7')).toMatchObject({ kind: 'isbn', valid: true });
    expect(parseBookNumber('0-306-40615-2')).toMatchObject({
      ean13: '9780306406157',
      short: '0306406152',
    });
    expect(parseBookNumber('ISBN-10: 080442957X')?.valid).toBe(true);
    expect(parseBookNumber('9798886451740')).toMatchObject({ kind: 'isbn', short: '' });
    expect(bookNumberContent('9780306406158')?.fields[0].note).toBe('check digit invalid');
    expect(values(bookNumberContent('9780306406157 51299'))).toMatchObject({ addOn: '51299' });
  });

  it('reads ISSN and ISMN', () => {
    expect(values(bookNumberContent('9770317847001'))).toEqual({
      issn: '0317-8471',
      ean13: '9770317847001',
      variant: '00',
    });
    expect(parseBookNumber('ISSN 0317-8471')).toMatchObject({
      ean13: '9770317847001',
      valid: true,
    });
    expect(bookNumberContent('9790260532113')?.label).toBe('Printed music');
    expect(parseBookNumber('M-2306-7118-7')).toMatchObject({ ean13: '9790230671187', valid: true });
    expect(parseBookNumber('hello')).toBeNull();
    expect(parseBookNumber('5901234123457')).toBeNull();
  });
});

describe('payments', () => {
  it('reads the EPC QR example (SEPA credit transfer)', () => {
    const text =
      'BCD\n001\n1\nSCT\nBPOTBEB1\nRed Cross of Belgium\nBE72000000001616\nEUR1\nCHAR\n\nUrgency fund\nSample EPC QR code';
    const p = epcContent(text);
    expect(values(p)).toEqual({
      name: 'Red Cross of Belgium',
      iban: 'BE72 0000 0000 1616',
      bic: 'BPOTBEB1',
      amount: 'EUR 1.00',
      purpose: 'CHAR',
      text: 'Urgency fund',
      information: 'Sample EPC QR code',
    });
    expect(p?.primaryAction).toBeUndefined();
    expect(epcContent('BCD\n003\n1\nSCT\n\n\n\n')).toBeNull();
    expect(epcContent(text.replace('BE72', 'BE73'))?.fields[1].note).toBe('check digits invalid');
  });

  it('reads the Swiss QR-bill example with a QR reference', () => {
    const text = [
      'SPC',
      '0200',
      '1',
      'CH4431999123000889012',
      'S',
      'Robert Schneider AG',
      'Rue du Lac',
      '1268',
      '2501',
      'Biel',
      'CH',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '1949.75',
      'CHF',
      'S',
      'Pia-Maria Rutschmann-Schnyder',
      'Grosse Marktgasse',
      '28',
      '9400',
      'Rorschach',
      'CH',
      'QRR',
      '210000000003139471430009017',
      'Order of 15 June 2020',
      'EPD',
      '//S1/10/10201409/11/200701/20/140.000-53/30/102673831/31/200615/32/7.7/33/7.7:139.40/40/0:30',
    ].join('\r\n');
    const p = swissQrContent(text);
    expect(values(p)).toEqual({
      iban: 'CH44 3199 9123 0008 8901 2',
      creditor: 'Robert Schneider AG, Rue du Lac 1268, 2501 Biel, CH',
      amount: 'CHF 1949.75',
      debtor: 'Pia-Maria Rutschmann-Schnyder, Grosse Marktgasse 28, 9400 Rorschach, CH',
      reference: '21 00000 00003 13947 14300 09017',
      message: 'Order of 15 June 2020',
      billInformation:
        '//S1/10/10201409/11/200701/20/140.000-53/30/102673831/31/200615/32/7.7/33/7.7:139.40/40/0:30',
    });
    expect(p?.fields[0].label).toBe('QR-IBAN');
    expect(isQrIban('CH5800791123000889012')).toBe(false);
    expect(parseSwissQr(text)?.data.referenceType).toBe('QRR');
    expect(formatQrReference('123')).toBe('123');
    const scor = text
      .replace('CH4431999123000889012', 'CH5800791123000889012')
      .replace('QRR\r\n210000000003139471430009017', 'SCOR\r\nRF18539007547034');
    expect(values(swissQrContent(scor)).reference).toBe('RF18 5390 0754 7034');
    expect(swissQrContent('SPC\r\n0200\r\n1')).toBeNull();
  });
});
