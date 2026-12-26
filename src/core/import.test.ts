import { utf8Encode } from './bytes';
import { createdCodeFields } from './identity';
import {
  createdInput,
  eventFieldFromDate,
  namePlaceholder,
  newEditor,
  renderInput,
  saveRequest,
  setField,
  setPayload,
  type DataType,
} from './editor';
import {
  APPLE_CALENDAR,
  APPLE_MAPS_CARD,
  GOOGLE_CALENDAR,
  GOOGLE_CONTACTS,
  IOS_CONTACT,
  OUTLOOK_CONTACT,
  OUTLOOK_INVITE,
} from './import-fixtures';
import {
  addPickedValue,
  decodeImport,
  importedEditor,
  importPayload,
  importTarget,
} from './import';
import { parseVCard, parseVEvent } from './parsers';
import { renderCode } from './render';

const open = (text: string, mimeType?: string) => importedEditor(importTarget(text, mimeType));
const lines = (...l: string[]) => l.join('\r\n');

describe('importTarget', () => {
  it.each<[string, DataType]>([
    [IOS_CONTACT, 'contact'],
    ['MECARD:N:Okafor,Adaeze;TEL:+14155550100;;', 'contact'],
    [GOOGLE_CALENDAR, 'event'],
    ['BEGIN:VEVENT\nSUMMARY:Rye\nDTSTART:20270112T190000\nEND:VEVENT', 'event'],
    ['WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;', 'wifi'],
    ['tel:+14155550100', 'phone'],
    ['mailto:orders@hollowoak.example?subject=Rye', 'email'],
    ['orders@hollowoak.example', 'email'],
    ['smsto:+14155550100:Two loaves', 'message'],
    ['geo:37.7955,-122.3937', 'location'],
    ['37.7955, -122.3937', 'location'],
    ['https://maps.apple.com/?ll=37.7955,-122.3937&q=Ferry%20Building', 'location'],
    ['https://maps.app.goo.gl/Xk3vB9QmT2rLw8aZ6', 'link'],
    ['https://hollowoak.example/menu?day=tue#rye', 'link'],
    ['www.hollowoak.example/menu', 'link'],
    ['https://id.gs1.org/01/09521234543213', 'link'],
    ['Two loaves of rye, please', 'text'],
    ['Rye is back! https://hollowoak.example/rye', 'text'],
    ['9781571452443', 'text'],
    ['M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100', 'text'],
    ['', 'text'],
  ])('%.60s → %s', (text, type) => {
    expect(importTarget(text).type).toBe(type);
    expect(importTarget(`\ufeff\r\n ${text}\r\n\r\n`).type).toBe(type);
  });

  it('uses the MIME type to look past what comes before a card, and nothing else', () => {
    const text = `Shared from Contacts\n${GOOGLE_CONTACTS}`;
    expect(importTarget(text).type).toBe('text');
    expect(importTarget(text, 'text/x-vcard').type).toBe('contact');
    expect(importTarget(`x\n${APPLE_CALENDAR}`, 'text/calendar; charset=utf-8').type).toBe('event');
    expect(importTarget('Just a note', 'text/x-vcard')).toEqual({
      type: 'text',
      text: 'Just a note',
    });
  });

  it('opens a place shared as a card as a place, but not a business with a map link', () => {
    expect(importTarget(APPLE_MAPS_CARD)).toEqual({
      type: 'location',
      text: 'geo:37.7955,-122.3937?q=Ferry%20Building',
    });
    const unnumbered = APPLE_MAPS_CARD.replace(
      /https:.*/,
      'https://maps.apple.com/place?place-id=I7C2'
    );
    expect(importTarget(unnumbered)).toEqual({
      type: 'link',
      text: 'https://maps.apple.com/place?place-id=I7C2',
      name: 'Ferry Building',
    });
    const business = lines(
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Hollow Oak Bakery',
      'TEL:+14155550100',
      'URL:https://maps.apple.com/?ll=37.7955,-122.3937',
      'END:VCARD'
    );
    expect(importTarget(business).type).toBe('contact');
  });

  it('reads a place name shared with its link or coordinates', () => {
    const geo = 'geo:37.7955,-122.3937?q=Ferry%20Building';
    for (const text of [
      'Ferry Building\nhttps://maps.google.com/?q=37.7955,-122.3937',
      'Ferry Building https://www.google.com/maps/@37.7955,-122.3937,17z',
      'https://maps.apple.com/?ll=37.7955,-122.3937\nFerry Building',
      'Ferry Building\n37.7955, -122.3937',
    ]) {
      expect(importTarget(text)).toEqual({ type: 'location', text: geo });
    }
    // The link's own name wins, and a short link keeps the name on the code.
    expect(
      importTarget('Look: https://maps.apple.com/?ll=37.7955,-122.3937&q=Ferry%20Building.').text
    ).toBe(geo);
    const short = importTarget(
      'Ferry Building\nSan Francisco, CA\n\nhttps://maps.app.goo.gl/Xk3vB9QmT2r'
    );
    expect(short).toEqual({
      type: 'link',
      text: 'https://maps.app.goo.gl/Xk3vB9QmT2r',
      name: 'Ferry Building, San Francisco, CA',
    });
    expect(importedEditor(short).name).toBe('Ferry Building, San Francisco, CA');
    // A message about a place keeps all its words.
    const message = `${'We are meeting by the clock tower. '.repeat(5)}https://maps.google.com/?q=37.7955,-122.3937`;
    expect(importTarget(message)).toEqual({ type: 'text', text: message });
  });

  it('keeps a geo: URI as it came, unless the pin is in its label', () => {
    const exact = 'geo:37.7955,-122.3937,12;u=35?q=Ferry%20Building';
    expect(importTarget(exact).text).toBe(exact);
    expect(open(exact).payload).toBe(exact);
    expect(setField(open(exact), 'latitude', '37.8').payload).toBe(
      'geo:37.8,-122.3937?q=Ferry%20Building'
    );
    expect(importTarget('geo:0,0?q=37.7955,-122.3937(Ferry%20Building)').text).toBe(
      'geo:37.7955,-122.3937?q=Ferry%20Building'
    );
  });

  it('never throws, and is quick on long hostile text', () => {
    const n = 100_000;
    const texts = [
      'BEGIN:VCARD',
      'BEGIN:VCARD\nN',
      'BEGIN:VCARD\nTEL;TYPE="x:1\nBDAY:20269999\nADR:;\nEND',
      'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20261345T996099\nDURATION:P\nRRULE:x',
      'BEGIN:VEVENT\nSUMMARY;ENCODING=QUOTED-PRINTABLE:=ZZ=\n',
      'https://',
      'https://maps.apple.com/?ll=%ZZ,%',
      'geo:',
      '\ud800',
      'a'.repeat(n),
      ' '.repeat(n) + 'a',
      '1'.repeat(n),
      '37.7955, '.repeat(n / 10),
      `geo:1,1${';'.repeat(n)}?\n`,
      `https://maps.google.com/?q=${'1'.repeat(n)}`,
      `https://www.google.com/maps/place/${'!3d1'.repeat(n / 4)}`,
      `https://${'a.'.repeat(n / 2)}!`,
      `${'https://maps.google.com '.repeat(n / 20)}`,
      `MECARD:${'A'.repeat(n)}`,
      `MATMSG:${'TO'.repeat(n / 2)}`,
      `WIFI:${';'.repeat(n)}x`,
      `MECARD:${';'.repeat(n)}x`,
      `BEGIN:VCARD\n${' x\n'.repeat(n / 3)}`,
      `BEGIN:VCARD\nNOTE;ENCODING=QUOTED-PRINTABLE:${'x=\n'.repeat(n / 3)}`,
      `BEGIN:VEVENT\nDTSTART:20270101\nRRULE:${'FREQ='.repeat(n / 5)}!`,
      `BEGIN:VCARD\nTEL${';"'.repeat(n / 2)}:1`,
      'a@'.repeat(n / 2),
      `a@${'b.'.repeat(n / 2)}`,
      `tel:${'1 '.repeat(n / 2)}!`,
    ];
    for (const text of texts) {
      const started = Date.now();
      const state = open(text);
      expect(typeof state.payload).toBe('string');
      const ms = Date.now() - started;
      if (ms > 1000) throw new Error(`${ms} ms for ${text.slice(0, 40)}`);
    }
  }, 60_000);
});

describe('importing a contact', () => {
  it('iOS Contacts: keeps the person, drops the photo and the app’s own properties', () => {
    expect(IOS_CONTACT.length).toBeGreaterThan(8000);
    const s = open(IOS_CONTACT, 'text/vcard');
    expect(s).toMatchObject({ type: 'contact', mode: 'new', format: 'qr', fieldsInSync: true });
    expect(s.payload).toBe(
      lines(
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Okafor;Adaeze;Ngozi;Dr.;PhD',
        'FN:Dr. Adaeze Ngozi Okafor PhD',
        'ORG:Hollow Oak Bakery;Front of House',
        'TITLE:Head baker',
        'TEL;TYPE=CELL:+1 (415) 555-0100',
        'TEL;TYPE=WORK:+1 (415) 555-0101',
        'TEL;TYPE=FAX:+1 (415) 555-0102',
        'EMAIL;TYPE=HOME:adaeze@okafor.example',
        'EMAIL:orders@hollowoak.example',
        'ADR;TYPE=WORK:;;12 Mill Lane\\nSuite 4;San Francisco;CA;94105;United States',
        'URL:https://hollowoak.example/menu',
        'BDAY:1990-04-15',
        'NOTE:Closed Mondays\\; ask for rye\\, not wheat.\\nSpeaks Igbo and a little French.',
        'END:VCARD'
      )
    );
    expect(s.fields).toEqual({
      givenName: 'Adaeze',
      familyName: 'Okafor',
      org: 'Hollow Oak Bakery, Front of House',
      title: 'Head baker',
      phone: '+1 (415) 555-0100',
      email: 'adaeze@okafor.example',
      url: 'https://hollowoak.example/menu',
      address: '12 Mill Lane\nSuite 4, San Francisco, CA, 94105, United States',
      note: 'Closed Mondays; ask for rye, not wheat.\nSpeaks Igbo and a little French.',
    });
    expect(namePlaceholder(s)).toBe('Dr. Adaeze Ngozi Okafor PhD');
    expect(saveRequest(s, 'save').ok).toBe(true);
  });

  it('keeps everything else when one field is edited', () => {
    const s = open(IOS_CONTACT);
    const married = setField(s, 'familyName', 'Okafor-Reyes').payload;
    expect(married).toContain(
      'N:Okafor-Reyes;Adaeze;Ngozi;Dr.;PhD\r\nFN:Dr. Adaeze Ngozi Okafor-Reyes PhD'
    );
    expect(married).toContain('BDAY:1990-04-15');
    const moved = setField(s, 'address', '1 Ferry Building, San Francisco').payload;
    expect(moved).toContain('ADR;TYPE=WORK:;;1 Ferry Building\\, San Francisco;;;;');
    expect(setField(s, 'org', 'Rye & Co').payload).toContain('ORG:Rye & Co\r\n');
  });

  it('Google Contacts: the first of several, with a birthday that has no year', () => {
    const s = open(GOOGLE_CONTACTS, 'text/x-vcard');
    expect(s.payload).toBe(
      lines(
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Ibáñez;José;;;',
        'FN:José Ibáñez',
        'ORG:Café Sol',
        'TEL;TYPE=CELL:+34 600 555 012',
        'EMAIL;TYPE=WORK:jose@cafe-sol.example',
        'ADR;TYPE=HOME:;;Calle Mayor 5;Madrid;;28013;ES',
        'URL:https://cafe-sol.example',
        'BDAY:--02-29',
        'END:VCARD'
      )
    );
  });

  it('Outlook: vCard 2.1 in Windows-1252 quoted-printable', () => {
    const s = open(OUTLOOK_CONTACT);
    expect(s.payload).toBe(
      lines(
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Müller;Jürgen;;Herr;',
        'FN:Jürgen Müller',
        'ORG:Müller’s Bäckerei;Einkauf',
        'TITLE:Inhaber',
        'TEL;TYPE=WORK:+49 (30) 5550 100',
        'TEL;TYPE=CELL:+49 170 5550 123',
        'EMAIL:juergen@baeckerei.example',
        'ADR;TYPE=WORK:;;Hauptstraße 7\\nHinterhof;Berlin;;10115;Deutschland',
        'URL:https://baeckerei.example',
        'BDAY:1975-03-08',
        'END:VCARD'
      )
    );
  });

  it('reads Apple’s stand-in year, and birthdays that are not dates', () => {
    const card = (bday: string) =>
      `BEGIN:VCARD\nVERSION:3.0\nN:Park;Jun;;;\nFN:Jun Park\n${bday}\nEND:VCARD`;
    const apple = open(card('BDAY;X-APPLE-OMIT-YEAR=1604;value=date:1604-04-15'));
    expect(apple.payload).toContain('BDAY:--04-15');
    expect(parseVCard(apple.payload)?.data).toMatchObject({
      birthday: '15 Apr',
      birthdayDate: { month: 4, day: 15 },
    });
    expect(open(card('BDAY;VALUE=text:circa 1800')).payload).toContain(
      'BDAY;VALUE=text:circa 1800'
    );
    expect(open(card('BDAY:1987-09-27T08:30:00-06:00')).payload).toContain('BDAY:1987-09-27');
  });

  it('keeps a company a company, and a display name in its own order', () => {
    const company = open(
      'BEGIN:VCARD\nVERSION:3.0\nN:;;;;\nFN:Hollow Oak Bakery\nORG:Hollow Oak Bakery;\nTEL:+14155550100\nX-ABShowAs:COMPANY\nEND:VCARD'
    );
    expect(company.fields).toMatchObject({
      givenName: '',
      familyName: '',
      org: 'Hollow Oak Bakery',
    });
    expect(namePlaceholder(company)).toBe('Hollow Oak Bakery');
    expect(setField(company, 'org', 'Rye & Co').payload).toContain(
      'N:;;;;\r\nFN:Rye & Co\r\nORG:Rye & Co'
    );
    const familyFirst = open('BEGIN:VCARD\nVERSION:3.0\nN:山田;太郎;;;\nFN:山田 太郎\nEND:VCARD');
    expect(familyFirst.payload).toContain('FN:山田 太郎');
  });

  it('keeps a card it can make nothing of as it came', () => {
    const empty = 'BEGIN:VCARD\r\nVERSION:3.0\r\nX-THING:1\r\nEND:VCARD';
    expect(open(empty).payload).toBe(empty);
  });

  it('replaces what a picker’s Editor holds, keeping its symbol options', () => {
    const before = { ...setField(newEditor('contact'), 'note', 'Old note'), format: 'aztec' };
    const after = importPayload(before, GOOGLE_CONTACTS);
    expect(after.format).toBe('aztec');
    expect(after.fields).toMatchObject({ givenName: 'José', note: '' });
  });
});

describe('importing an event', () => {
  it('Google Calendar: the time zone, the repeat and the event’s own description', () => {
    const s = open(GOOGLE_CALENDAR, 'text/calendar');
    expect(s.fields).toEqual({
      summary: 'Sourdough workshop',
      location: 'Hollow Oak Bakery, 12 Mill Lane, San Francisco, CA 94105, USA',
      allDay: false,
      start: '2027-01-12 19:00',
      end: '2027-01-12 20:30',
      description:
        'Bring an apron, and a jar.\n\nMenu: https://hollowoak.example/rye?day=tue&seats=2',
    });
    expect(s.payload).toBe(
      lines(
        'BEGIN:VEVENT',
        'SUMMARY:Sourdough workshop',
        'DTSTART;TZID=America/Los_Angeles:20270112T190000',
        'DTEND;TZID=America/Los_Angeles:20270112T203000',
        'RRULE:FREQ=WEEKLY;COUNT=6;BYDAY=TU',
        'LOCATION:Hollow Oak Bakery\\, 12 Mill Lane\\, San Francisco\\, CA 94105\\, USA',
        'DESCRIPTION:Bring an apron\\, and a jar.\\n\\nMenu: https://hollowoak.example/rye?day=tue&seats=2',
        'END:VEVENT'
      )
    );
    expect(namePlaceholder(s)).toBe('Sourdough workshop');
    expect(parseVEvent(GOOGLE_CALENDAR)?.data.organizer).toBe('Okafor: Adaeze');
  });

  it('Apple Calendar: all-day events end on their last day', () => {
    const s = open(APPLE_CALENDAR);
    expect(s.fields).toMatchObject({
      summary: 'Market weekend',
      location: 'Ferry Building, San Francisco, CA 94111, United States',
      allDay: true,
      start: '2027-03-06',
      end: '2027-03-07',
      description: '',
    });
    expect(s.payload).toContain('DTSTART;VALUE=DATE:20270306\r\nDTEND;VALUE=DATE:20270308');
    expect(s.payload).toContain('URL:https://market.example/spring');
    const longer = setField(s, 'end', '2027-03-31');
    expect(longer.payload).toContain('DTEND;VALUE=DATE:20270401');
    // Generators often write the same day twice.
    const same =
      'BEGIN:VEVENT\nSUMMARY:x\nDTSTART;VALUE=DATE:20270306\nDTEND;VALUE=DATE:20270306\nEND:VEVENT';
    expect(open(same).fields.end).toBe('2027-03-06');
  });

  it('Outlook: the IANA name for a Windows time zone', () => {
    const s = open(OUTLOOK_INVITE);
    expect(s.payload).toContain(
      'DTSTART;TZID=America/Los_Angeles:20270118T140000\r\nDTEND;TZID=America/Los_Angeles:20270118T150000'
    );
    expect(s.fields).toMatchObject({ summary: 'Budget review', start: '2027-01-18 14:00' });
    expect(s.payload).not.toContain('REMINDER');
  });

  it('shows UTC in the device’s time and keeps the payload in UTC', () => {
    const s = open(
      'BEGIN:VEVENT\nSUMMARY:Launch call\nDTSTART:20270601T003015Z\nDTEND:20270601T013000Z\nEND:VEVENT'
    );
    expect(s.fields.start).toBe(eventFieldFromDate(new Date('2027-06-01T00:30:00Z'), false));
    expect(s.payload).toContain('DTSTART:20270601T003015Z');
    const later = eventFieldFromDate(new Date('2027-06-02T08:00:00Z'), false);
    expect(setField(s, 'start', later).payload).toContain(
      'DTSTART:20270602T080000Z\r\nDTEND:20270602T090000Z'
    );
  });

  it('works out the end from a DURATION', () => {
    const event = (start: string, duration: string) =>
      open(`BEGIN:VEVENT\nSUMMARY:x\nDTSTART${start}\nDURATION:${duration}\nEND:VEVENT`).fields.end;
    expect(event(':20270112T233000', 'PT1H30M')).toBe('2027-01-13 01:00');
    expect(event(';VALUE=DATE:20270112', 'P2D')).toBe('2027-01-13');
  });

  it('reads the vCalendar 1.0 some Android calendars share', () => {
    const s = open(
      lines(
        'BEGIN:VCALENDAR',
        'VERSION:1.0',
        'BEGIN:VEVENT',
        'SUMMARY;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Caf=C3=A9 =',
        'Sol',
        'DTSTART:20270112T190000',
        'DTEND:20270112T200000',
        'RRULE:W1 TU #0',
        'END:VEVENT',
        'END:VCALENDAR'
      ),
      'text/x-vcalendar'
    );
    expect(s.fields.summary).toBe('Café Sol');
    expect(s.payload).not.toContain('RRULE');
  });
});

describe('importing the rest', () => {
  it('keeps their text as it came, and completes a link and an address', () => {
    expect(open('WIFI:T:SAE;S:Oak;P:a\\;b;R:1;;').payload).toBe('WIFI:T:SAE;S:Oak;P:a\\;b;R:1;;');
    expect(open('smsto:+14155550100:Two loaves').fields).toEqual({
      to: '+14155550100',
      body: 'Two loaves',
    });
    expect(open('www.hollowoak.example').payload).toBe('https://www.hollowoak.example');
    expect(open('orders@hollowoak.example').payload).toBe('mailto:orders@hollowoak.example');
    expect(open('  two\n  lines \n').payload).toBe('two\n  lines');
  });

  it('keeps all of an import that does not fit, and says so', () => {
    const note = 'Sourdough. '.repeat(400).trim();
    const s = open(`BEGIN:VCARD\nVERSION:3.0\nN:Park;Jun;;;\nFN:Jun Park\nNOTE:${note}\nEND:VCARD`);
    expect(s.fields.note).toBe(note);
    expect(s.payload).toContain(note);
    expect(renderCode(renderInput(s)).ok).toBe(false);
    expect(saveRequest(s, 'save')).toMatchObject({ ok: false });
  });

  it('saves with the imported type', () => {
    for (const [text, parsedType] of [
      [IOS_CONTACT, 'vcard'],
      [APPLE_CALENDAR, 'vevent'],
      [APPLE_MAPS_CARD, 'geo'],
    ]) {
      expect(createdCodeFields(createdInput(open(text)), new Date()).parsedType).toBe(parsedType);
    }
  });

  it('leaves setPayload exact', () => {
    expect(setPayload(newEditor('contact'), IOS_CONTACT).payload).toBe(IOS_CONTACT);
  });
});

describe('decodeImport', () => {
  it('reads UTF-8, UTF-16 and Windows-1252 files', () => {
    const text = 'BEGIN:VCARD\r\nFN:Jürgen Müller\r\nEND:VCARD';
    const utf16 = (little: boolean) =>
      Uint8Array.from(
        [...`\ufeff${text}`].flatMap((c) => {
          const n = c.charCodeAt(0);
          return little ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff];
        })
      );
    expect(decodeImport(utf8Encode(`\ufeff${text}`))).toBe(text);
    expect(decodeImport(utf16(true))).toBe(text);
    expect(decodeImport(utf16(false))).toBe(text);
    expect(decodeImport(Uint8Array.from([...text].map((c) => c.charCodeAt(0))))).toBe(text);
    expect(decodeImport(new Uint8Array())).toBe('');
  });

  it('puts back together a character that folding cut in two', () => {
    const [a, b] = utf8Encode('é');
    const bytes = Uint8Array.from([
      ...utf8Encode('NOTE:Caf'),
      a,
      13,
      10,
      32,
      b,
      ...utf8Encode('\r\nEND'),
    ]);
    expect(decodeImport(bytes)).toBe('NOTE:Café\r\nEND');
  });
});

describe('addPickedValue', () => {
  it('replaces a phone number, without the marks Contacts puts around it', () => {
    const typed = setField(newEditor('phone'), 'number', '911');
    const state = addPickedValue(typed, '\u202a(415)\u00a0555\u20110132\u202c');
    expect(state.fields.number).toBe('(415) 555-0132');
    expect(state.payload).toBe('tel:(415)555-0132');
  });

  it('adds to who a message goes to, once, and keeps the message', () => {
    const typed = setField(setField(newEditor('message'), 'to', '+1 415 555 0199'), 'body', 'Hi');
    const added = addPickedValue(typed, '+1 (415) 555-0132,,42#');
    expect(added.fields).toMatchObject({ to: '+1 415 555 0199, +1 (415) 555-0132', body: 'Hi' });
    expect(addPickedValue(added, '+14155550199')).toBe(added);
  });

  it('adds an email address', () => {
    const one = addPickedValue(newEditor('email'), 'ana@ferrybuilding.example');
    const two = addPickedValue(one, 'li.wei@example.com');
    expect(two.payload).toBe('mailto:ana@ferrybuilding.example,li.wei@example.com');
    expect(addPickedValue(two, 'Ana@FerryBuilding.example')).toBe(two);
  });

  it('ignores an empty value', () => {
    const state = newEditor('phone');
    expect(addPickedValue(state, ' ')).toBe(state);
  });
});
