/**
 * @jest-environment node
 */
import { latin1Encode, toHex, utf8Decode, utf8Encode } from './bytes';
import {
  buildPayload,
  colorProblem,
  createdInput,
  DATA_TYPES,
  dataTypeForCode,
  dataTypeForFormat,
  defaultErrorCorrection,
  editorFromCode,
  editorTitle,
  effectiveText,
  encodedBytes,
  errorCorrectionChoices,
  FIELD_SPECS,
  formatChoices,
  formatToRemember,
  namePlaceholder,
  newEditor,
  newEditorForFormat,
  normalizeLink,
  parsePayload,
  previewPills,
  renderInput,
  saveActions,
  saveRequest,
  setColors,
  setCoordinates,
  setErrorCorrection,
  setField,
  setFormat,
  setName,
  setPayload,
  setQuietZone,
  setSize,
  sizeChoices,
  startingFormat,
  type EditorState,
  type FieldValue,
  toggleSign,
  maskEventTime,
  eventFieldDate,
  eventFieldFromDate,
  suggestedEventTime,
  payloadEntry,
} from './editor';
import { getFormat } from './formats';
import { buildCreatedCode } from './identity';
import { scannedCodeFields, type Code } from './model';
import { GS } from './parsers/gs1';
import { renderCode } from './render';
import { BINARY_SCAN, GS1_128_SCAN, UPCA_AS_EAN13_SCAN, WIFI_SCAN } from './test-fixtures';

const NOW = new Date(2026, 10, 30, 12, 0);

function fill(state: EditorState, values: Record<string, FieldValue>): EditorState {
  return Object.entries(values).reduce((s, [k, v]) => setField(s, k, v), state);
}

function scannedCode(result: typeof WIFI_SCAN, id = 'scan1'): Code {
  return {
    id,
    kind: 'scanned',
    ...scannedCodeFields(result, NOW),
    name: null,
    notes: '',
    starred: false,
    renderOptions: null,
    copiedFromId: null,
    identity: 'x',
    scanCount: 1,
    lastScannedAt: NOW.getTime(),
    lastUsedAt: NOW.getTime(),
    createdAt: NOW.getTime(),
    updatedAt: NOW.getTime(),
  };
}

const VCARD = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'N:Okafor;Adaeze;;;',
  'FN:Adaeze Okafor',
  'ORG:Hollow Oak Bakery',
  'TITLE:Head baker',
  'TEL;TYPE=CELL:+44 7700 900123',
  'TEL;TYPE=WORK:+44 20 7946 0958',
  'EMAIL;TYPE=WORK:adaeze@hollowoak.example',
  'URL:https://hollowoak.example',
  'END:VCARD',
].join('\r\n');

const VEVENT = [
  'BEGIN:VEVENT',
  'SUMMARY:Sourdough workshop',
  'DTSTART:20261212T100000Z',
  'DTEND:20261212T130000Z',
  'LOCATION:Hollow Oak Bakery\\, 12 Mill Lane',
  'DESCRIPTION:Bring an apron',
  'URL:https://hollowoak.example/workshop',
  'END:VEVENT',
].join('\r\n');

describe('data types', () => {
  it('lists the Create grid in order with natural formats', () => {
    expect(DATA_TYPES.map((t) => t.label)).toEqual([
      'Text',
      'Link',
      'Wi-Fi',
      'Contact',
      'Event',
      'Email',
      'Phone',
      'Message',
      'Location',
      'Product no.',
      'GS1 data',
      'Raw bytes',
    ]);
    for (const t of DATA_TYPES) expect(getFormat(t.naturalFormat)?.creatable).toBe(true);
    expect(startingFormat('wifi')).toBe('qr');
    expect(startingFormat('link')).toBe('qr');
    expect(startingFormat('product')).toBe('ean13');
    expect(startingFormat('gs1')).toBe('gs1-128');
  });

  it('starts in the last format picked for the type', () => {
    expect(startingFormat('text', { text: 'datamatrix' })).toBe('datamatrix');
    expect(startingFormat('text', { text: 'qr-model1' })).toBe('qr');
    expect(newEditor('product', { lastFormats: { product: 'upca' } }).format).toBe('upca');
  });

  it('describes every type’s fields', () => {
    expect(FIELD_SPECS.wifi.map((f) => f.label)).toEqual([
      'Name',
      'Password',
      'Security',
      'Hidden network',
    ]);
    expect(FIELD_SPECS.wifi[2].options?.map((o) => o.label)).toEqual(['WPA/2/3', 'WEP', 'None']);
    for (const t of DATA_TYPES) expect(FIELD_SPECS[t.id].length).toBeGreaterThan(0);
  });
});

describe('Wi-Fi', () => {
  it('builds the payload from the fields', () => {
    let s = newEditor('wifi');
    expect(editorTitle(s)).toBe('Wi-Fi network');
    expect(s.payload).toBe('');
    s = fill(s, { ssid: 'Hollow Oak Guest', password: 'sourdough-starter' });
    expect(s.payload).toBe('WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;');
    s = setField(s, 'hidden', true);
    expect(s.payload).toBe('WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:true;;');
    s = setField(s, 'security', 'nopass');
    expect(s.payload).toBe('WIFI:T:nopass;S:Hollow Oak Guest;H:true;;');
    expect(namePlaceholder(s, NOW)).toBe('Hollow Oak Guest');
  });

  it('escapes special characters and reads them back', () => {
    const s = fill(newEditor('wifi'), { ssid: 'Café;Bar', password: 'a:b,c"d\\e' });
    expect(s.payload).toBe('WIFI:T:WPA;S:Café\\;Bar;P:a\\:b\\,c\\"d\\\\e;;');
    expect(parsePayload('wifi', s.payload)?.fields).toMatchObject({
      ssid: 'Café;Bar',
      password: 'a:b,c"d\\e',
    });
  });

  it('follows payload edits, and keeps the fields when the payload stops parsing', () => {
    let s = setPayload(newEditor('wifi'), 'WIFI:S:Attic;T:WEP;P:0123456789;H:true;;');
    expect(s.fields).toEqual({
      ssid: 'Attic',
      password: '0123456789',
      security: 'WEP',
      hidden: true,
    });
    expect(s.fieldsInSync).toBe(true);
    s = setPayload(s, 'WIFI:S:Att');
    expect(s.fieldsInSync).toBe(true);
    s = setPayload(s, 'not wifi at all');
    expect(s.fieldsInSync).toBe(false);
    expect(s.fields.ssid).toBe('Att');
    expect(s.payload).toBe('not wifi at all');
    s = setField(s, 'ssid', 'Attic');
    expect(s.fieldsInSync).toBe(true);
    // 'WIFI:S:Att' had no password, so it read as an open network.
    expect(s.payload).toBe('WIFI:T:nopass;S:Attic;;');
  });

  it('keeps a scanned WPA2-EAP network’s settings when another field changes', () => {
    const eap = 'WIFI:T:WPA2-EAP;S:Campus;E:PEAP;PH2:MSCHAPV2;I:alice;P:hunter2;;';
    let s = setPayload(newEditor('wifi'), eap);
    expect(s.fields.security).toBe('WPA');
    s = setField(s, 'password', 'correct horse');
    expect(s.payload).toBe(
      'WIFI:T:WPA2-EAP;S:Campus;P:correct horse;E:PEAP;I:alice;PH2:MSCHAPV2;;'
    );
    s = setField(s, 'security', 'WEP');
    expect(s.payload).toBe('WIFI:T:WEP;S:Campus;P:correct horse;;');
  });

  it('shows format, size and error correction pills', () => {
    const s = fill(newEditor('wifi'), { ssid: 'Hollow Oak Guest', password: 'sourdough-starter' });
    const r = renderCode(renderInput(s));
    expect(r.ok).toBe(true);
    expect(previewPills(s, r)).toEqual(['QR Code', r.ok ? r.sizeLabel : '', 'EC M']);
    const h = setErrorCorrection(s, 'H');
    const rh = renderCode(renderInput(h));
    expect(previewPills(h, rh)[2]).toBe('EC H');
    expect(rh.ok && r.ok && rh.width > r.width).toBe(true);
  });
});

describe('maskEventTime', () => {
  it('lays digits out as a date and time as they are typed', () => {
    expect(maskEventTime('2026', false)).toBe('2026');
    expect(maskEventTime('20261', false)).toBe('2026-1');
    expect(maskEventTime('202612131', false)).toBe('2026-12-13 1');
    expect(maskEventTime('202612131930', false)).toBe('2026-12-13 19:30');
    expect(maskEventTime('2026-12-13 19:305', false)).toBe('2026-12-13 19:30');
  });

  it('lets backspace remove a separator with its digit', () => {
    expect(maskEventTime('2026-', false)).toBe('2026');
    expect(maskEventTime('2026-12-13 ', false)).toBe('2026-12-13');
  });

  it('stops at the date for all-day events', () => {
    expect(maskEventTime('2026121319', true)).toBe('2026-12-13');
  });

  it('accepts a pasted time with a T', () => {
    expect(maskEventTime('2026-12-12T10:00', false)).toBe('2026-12-12 10:00');
  });
});

describe('event pickers', () => {
  it('reads an event field as a wall-clock date and writes it back', () => {
    const d = eventFieldDate('2026-12-12 10:00');
    expect(d && [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual(
      [2026, 11, 12, 10, 0]
    );
    expect(eventFieldFromDate(d!, false)).toBe('2026-12-12 10:00');
    expect(eventFieldFromDate(d!, true)).toBe('2026-12-12');
    expect(eventFieldFromDate(eventFieldDate('2027-03-06')!, true)).toBe('2027-03-06');
    expect(eventFieldFromDate(eventFieldDate('2027-03-06')!, false)).toBe('2027-03-06 09:00');
  });

  it('names no date for a partial or impossible field', () => {
    expect(eventFieldDate('')).toBeNull();
    expect(eventFieldDate('2026-12-1')).toBeNull();
    expect(eventFieldDate('2026-02-30')).toBeNull();
  });

  it('suggests the next whole hour, and an end an hour after the start', () => {
    const now = new Date(2026, 11, 13, 19, 42);
    expect(eventFieldFromDate(suggestedEventTime('start', '', false, now), false)).toBe(
      '2026-12-13 20:00'
    );
    expect(eventFieldFromDate(suggestedEventTime('end', '', false, now), false)).toBe(
      '2026-12-13 21:00'
    );
    expect(
      eventFieldFromDate(suggestedEventTime('end', '2026-12-12 10:00', false, now), false)
    ).toBe('2026-12-12 11:00');
    expect(eventFieldFromDate(suggestedEventTime('end', '2027-03-06', true, now), true)).toBe(
      '2027-03-06'
    );
  });
});

describe('payloadEntry', () => {
  it('picks a keyboard from the format', () => {
    expect(payloadEntry('ean13')).toBe('digits');
    expect(payloadEntry('itf14')).toBe('digits');
    expect(payloadEntry('isbn')).toBe('digits-dashes');
    expect(payloadEntry('code39')).toBe('capitals');
    expect(payloadEntry('qr')).toBe('text');
    expect(payloadEntry('not-a-format')).toBe('text');
  });
});

describe('toggleSign', () => {
  it('flips a coordinate typed on a keypad with no minus key', () => {
    expect(toggleSign('47.6062')).toBe('-47.6062');
    expect(toggleSign('-122.3321')).toBe('122.3321');
    expect(toggleSign('−122.3321')).toBe('122.3321');
    expect(toggleSign('+33.8688')).toBe('-33.8688');
    expect(toggleSign(' 151,2093 ')).toBe('-151,2093');
    expect(toggleSign('')).toBe('-');
    expect(toggleSign('-')).toBe('');
  });
});

describe('the other data types', () => {
  it('Text and Link', () => {
    const t = setField(newEditor('text'), 'text', 'Back in 10 minutes\nRing the bell');
    expect(t.payload).toBe('Back in 10 minutes\nRing the bell');
    expect(normalizeLink('everycode.cobular.com/formats')).toBe(
      'https://everycode.cobular.com/formats'
    );
    expect(normalizeLink('http://example.com')).toBe('http://example.com');
    expect(normalizeLink('mailto:a@b.co')).toBe('mailto:a@b.co');
    expect(normalizeLink('just words')).toBe('just words');
    const l = setField(
      newEditor('link'),
      'url',
      'everycode.cobular.com/formats?filter=create-only'
    );
    expect(l.payload).toBe('https://everycode.cobular.com/formats?filter=create-only');
    expect(namePlaceholder(l, NOW)).toBe('everycode.cobular.com/formats');
  });

  it('Contact: vCard both ways, keeping the second phone', () => {
    let s = setPayload(newEditor('contact'), VCARD);
    expect(s.fields).toMatchObject({
      givenName: 'Adaeze',
      familyName: 'Okafor',
      org: 'Hollow Oak Bakery',
      title: 'Head baker',
      phone: '+44 7700 900123',
      email: 'adaeze@hollowoak.example',
      url: 'https://hollowoak.example',
    });
    s = setField(s, 'org', 'Hollow Oak Bakery & Café');
    expect(s.payload).toContain('ORG:Hollow Oak Bakery & Café');
    expect(s.payload).toContain('TEL;TYPE=CELL:+44 7700 900123');
    expect(s.payload).toContain('TEL;TYPE=WORK:+44 20 7946 0958');
    expect(s.payload).toContain('EMAIL;TYPE=WORK:adaeze@hollowoak.example');
    expect(s.payload).toContain('FN:Adaeze Okafor');
    expect(namePlaceholder(s, NOW)).toBe('Adaeze Okafor');
  });

  it('Contact: MECARD and a new card', () => {
    const m = setPayload(
      newEditor('contact'),
      'MECARD:N:Okafor,Adaeze;TEL:+447700900123;EMAIL:adaeze@hollowoak.example;;'
    );
    expect(m.fields).toMatchObject({
      givenName: 'Adaeze',
      familyName: 'Okafor',
      phone: '+447700900123',
    });
    const s = fill(newEditor('contact'), {
      givenName: 'Jun',
      familyName: 'Park',
      phone: '+1 415 555 0100',
    });
    expect(s.payload).toBe(
      'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Park;Jun;;;\r\nFN:Jun Park\r\nTEL;TYPE=CELL:+1 415 555 0100\r\nEND:VCARD'
    );
  });

  it('Event: times both ways, keeping UTC and the URL', () => {
    let s = setPayload(newEditor('event'), VEVENT);
    expect(s.fields).toEqual({
      summary: 'Sourdough workshop',
      location: 'Hollow Oak Bakery, 12 Mill Lane',
      allDay: false,
      // UTC times show in the device's time, whatever that is where the tests run.
      start: eventFieldFromDate(new Date('2026-12-12T10:00:00Z'), false),
      end: eventFieldFromDate(new Date('2026-12-12T13:00:00Z'), false),
      description: 'Bring an apron',
    });
    s = setField(s, 'summary', 'Rye workshop');
    expect(s.payload).toBe(
      [
        'BEGIN:VEVENT',
        'SUMMARY:Rye workshop',
        'DTSTART:20261212T100000Z',
        'DTEND:20261212T130000Z',
        'LOCATION:Hollow Oak Bakery\\, 12 Mill Lane',
        'DESCRIPTION:Bring an apron',
        'URL:https://hollowoak.example/workshop',
        'END:VEVENT',
      ].join('\r\n')
    );
    s = setField(s, 'start', eventFieldFromDate(new Date('2026-12-13T09:30:00Z'), false));
    expect(s.fields.end).toBe(eventFieldFromDate(new Date('2026-12-13T12:30:00Z'), false));
    expect(s.payload).toContain('DTSTART:20261213T093000Z\r\nDTEND:20261213T123000Z');
    const allDay = fill(newEditor('event'), {
      summary: 'Market day',
      allDay: true,
      start: '2027-03-06',
    });
    expect(allDay.payload).toBe(
      'BEGIN:VEVENT\r\nSUMMARY:Market day\r\nDTSTART;VALUE=DATE:20270306\r\nEND:VEVENT'
    );
  });

  it('Email, Phone and Message', () => {
    let e = setPayload(
      newEditor('email'),
      'mailto:orders@hollowoak.example?cc=jun@hollowoak.example&subject=Order%20%2342&body=Two%20loaves'
    );
    expect(e.fields).toEqual({
      to: 'orders@hollowoak.example',
      subject: 'Order #42',
      body: 'Two loaves',
    });
    e = setField(e, 'body', 'Three loaves');
    expect(e.payload).toBe(
      'mailto:orders@hollowoak.example?cc=jun%40hollowoak.example&subject=Order%20%2342&body=Three%20loaves'
    );
    expect(setPayload(newEditor('email'), 'jun@hollowoak.example').fields.to).toBe(
      'jun@hollowoak.example'
    );
    const p = setField(newEditor('phone'), 'number', '+44 20 7946 0958');
    expect(p.payload).toBe('tel:+442079460958');
    expect(setPayload(p, 'tel:+1-415-555-0100').fields.number).toBe('+1-415-555-0100');
    const m = fill(newEditor('message'), { to: '+44 7700 900123', body: 'Running late' });
    expect(m.payload).toBe('sms:+447700900123?body=Running%20late');
    expect(setPayload(m, 'SMSTO:+447700900123:On my way').fields).toEqual({
      to: '+447700900123',
      body: 'On my way',
    });
  });

  it('Location', () => {
    const s = fill(newEditor('location'), {
      latitude: '51.501364',
      longitude: '-0.14189',
      query: 'Buckingham Palace',
    });
    expect(s.payload).toBe('geo:51.501364,-0.14189?q=Buckingham%20Palace');
    expect(setPayload(s, 'geo:48.8584,2.2945').fields).toEqual({
      latitude: '48.8584',
      longitude: '2.2945',
      query: '',
    });
    expect(setField(s, 'latitude', '123').payload).toBe('');
  });

  it('Location, filled in from the device', () => {
    const place = setField(newEditor('location'), 'query', 'Buckingham Palace');
    expect(setCoordinates(place, 51.50136412, -0.14189034).payload).toBe(
      'geo:51.501364,-0.14189?q=Buckingham%20Palace'
    );
    // Null Island: no "-0", and no exponents.
    expect(setCoordinates(place, 0.0000012, -0.0000001).fields).toMatchObject({
      latitude: '0.000001',
      longitude: '0',
    });
    // The height belonged to the point before.
    const summit = setPayload(newEditor('location'), 'geo:45.8326,6.8652,4808');
    expect(setCoordinates(summit, 48.8584, 2.2945).payload).toBe('geo:48.8584,2.2945');
  });

  it('Product number in EAN-13, ISBN or UPC-A', () => {
    let s = setField(newEditor('product'), 'number', '978 0306 40615 7');
    expect(s.payload).toBe('9780306406157');
    expect(s.format).toBe('ean13');
    expect(formatChoices(s).map((f) => f.id)).toEqual(
      expect.arrayContaining(['ean13', 'isbn', 'code128', 'qr', 'datamatrix'])
    );
    expect(formatChoices(s).map((f) => f.id)).not.toContain('upca');
    s = setFormat(s, 'isbn');
    expect(renderCode(renderInput(s)).ok).toBe(true);
    expect(formatToRemember(s)).toEqual({ type: 'product', format: 'isbn' });
    const upc = setFormat(setField(newEditor('product'), 'number', '03600029145'), 'upca');
    expect(utf8Decode(encodedBytes(upc))).toBe('036000291452');
  });

  it('GS1 data, stored with GS separators', () => {
    let s = fill(newEditor('gs1'), { gtin: '09521234543213', expiry: '271231', batch: 'ABC123' });
    expect(s.payload).toBe('(01)09521234543213(17)271231(10)ABC123');
    expect(utf8Decode(encodedBytes(s))).toBe('010952123454321317271231' + '10ABC123');
    s = setField(s, 'serial', 'SN-0042');
    expect(utf8Decode(encodedBytes(s))).toBe(`01095212345432131727123110ABC123${GS}21SN-0042`);
    s = setField(s, 'more', '(3103)000123');
    expect(s.payload).toBe('(01)09521234543213(17)271231(10)ABC123(21)SN-0042(3103)000123');
    expect(renderCode(renderInput(s)).ok).toBe(true);
    const back = setPayload(
      newEditor('gs1'),
      `0109521234543213${'3103000123'}10ABC123${GS}21SN-0042`
    );
    expect(back.fields).toEqual({
      gtin: '09521234543213',
      expiry: '',
      batch: 'ABC123',
      serial: 'SN-0042',
      more: '(3103)000123',
    });
  });

  it('Raw bytes as hex', () => {
    const jpegMagic = 'ff d8 ff e0 00 10 4a 46 49 46 00 80';
    let s = setField(newEditor('bytes'), 'hex', jpegMagic);
    expect(s.payload).toBe('FF D8 FF E0 00 10 4A 46 49 46 00 80');
    expect(toHex(encodedBytes(s)).toLowerCase()).toBe(jpegMagic);
    expect(formatChoices(s).every((f) => f.input.charset === 'any')).toBe(true);
    expect(formatChoices(s).map((f) => f.id)).toContain('qr');
    expect(renderCode(renderInput(s)).ok).toBe(true);
    expect(toHex(createdInput(s).bytes!).toLowerCase()).toBe(jpegMagic);
    s = setPayload(s, 'FF D8 F');
    expect(s.fieldsInSync).toBe(false);
    expect(saveRequest(s, 'save')).toEqual({ ok: false, message: 'Use pairs of hex digits' });
    // UTF-8 bytes save as text, so a later scan of the code merges into it.
    const utf8 = setPayload(newEditor('bytes'), toHex(utf8Encode('Grüße')));
    expect(effectiveText(utf8)).toBe('Grüße');
  });
});

describe('symbol options', () => {
  it('offers error correction with its recovery', () => {
    expect(errorCorrectionChoices('qr')).toEqual([
      { value: 'L', label: 'L', recovery: '7%' },
      { value: 'M', label: 'M', recovery: '15%' },
      { value: 'Q', label: 'Q', recovery: '25%' },
      { value: 'H', label: 'H', recovery: '30%' },
    ]);
    expect(errorCorrectionChoices('code128')).toEqual([]);
    expect(defaultErrorCorrection('qr')).toBe('M');
    expect(defaultErrorCorrection('micro-qr')).toBe('M');
    expect(defaultErrorCorrection('hanxin')).toBe('L1');
    expect(defaultErrorCorrection('datamatrix')).toBeNull();
    const s = setField(newEditor('text'), 'text', 'Hello');
    expect(setErrorCorrection(s, 'X')).toBe(s);
  });

  it('resets options that do not apply after a format change', () => {
    let s = setSize(setErrorCorrection(setField(newEditor('text'), 'text', 'SN 4711'), 'Q'), '3');
    expect(s.options).toMatchObject({ eclevel: 'Q', version: '3' });
    s = setFormat(s, 'datamatrix');
    expect(s.options).toMatchObject({ eclevel: null, version: null });
    expect(previewPills(s)).toEqual(['Data Matrix']);
    s = setFormat(s, 'qr');
    expect(s.options.eclevel).toBe('M');
    expect(setFormat(s, 'qr-model1')).toBe(s);
    expect(setFormat(s, 'gs1-qr').options.eclevel).toBe('M');
  });

  it('offers every size bwip-js can draw', () => {
    expect(sizeChoices('qr')).toHaveLength(41);
    expect(sizeChoices('qr')[4]).toEqual({ value: '4', label: 'v4 · 33×33' });
    expect(sizeChoices('code128')).toEqual([{ value: null, label: 'Auto' }]);
    const tiny: Record<string, string> = {
      qr: '1',
      'micro-qr': '1',
      rmqr: '1',
      hanxin: '1',
      datamatrix: '1',
      'datamatrix-rect': '1',
    };
    for (const [format, text] of Object.entries(tiny)) {
      // Every size of the small formats; a sample of QR's 40 and Han Xin's 84.
      const sizes = sizeChoices(format).filter(
        (c, i, all) => all.length < 40 || i < 4 || i % 10 === 0 || i === all.length - 1
      );
      for (const size of sizes) {
        const r = renderCode({ format, text, options: size.value ? { version: size.value } : {} });
        expect([format, size.value, r.ok]).toEqual([format, size.value, true]);
        if (r.ok && size.value && r.version) expect(r.version).toBe(size.value);
      }
    }
    // GS1 data needs room: the smallest sizes report bwip-js's reason instead.
    const gtin = '(01)09521234543213';
    expect(
      renderCode({ format: 'gs1-datamatrix', text: gtin, options: { version: '10x10' } })
    ).toMatchObject({
      ok: false,
      problem: 'render',
    });
    expect(
      renderCode({ format: 'gs1-datamatrix', text: gtin, options: { version: '16x16' } }).ok
    ).toBe(true);
    expect(renderCode({ format: 'gs1-qr', text: gtin, options: { version: '2' } }).ok).toBe(true);
  });

  it('keeps colours dark on light', () => {
    let s = setField(newEditor('text'), 'text', 'Hello');
    s = setColors(s, '#1b2a4a', '#fff8e7');
    expect(s.options).toMatchObject({ barcolor: '1B2A4A', backgroundcolor: 'FFF8E7' });
    expect(colorProblem(s.options)).toBeNull();
    expect(setColors(s, 'red', 'FFFFFF')).toBe(s);
    const inverted = setColors(s, 'FFFFFF', '000000');
    expect(colorProblem(inverted.options)).toBe('Use a dark color on a light background');
    const r = renderCode(renderInput(inverted));
    expect(r.ok && r.bwipOptions).toMatchObject({ barcolor: '000000', backgroundcolor: 'FFFFFF' });
  });

  it('turns the quiet zone off and on', () => {
    const s = setField(newEditor('text', { quietZone: false }), 'text', 'Hello');
    expect(s.options.quietZone).toBe(false);
    expect(renderInput(setQuietZone(s, true)).options?.quietZone).toBe(true);
  });

  it('tidies the payload for the format', () => {
    const s = setFormat(setField(newEditor('text'), 'text', 'everycode-42'), 'code39');
    expect(effectiveText(s)).toBe('EVERYCODE-42');
    expect(s.payload).toBe('everycode-42');
    expect(renderCode(renderInput(s)).ok).toBe(true);
  });
});

describe('modes and saving', () => {
  it('saves a new code', () => {
    const s = fill(newEditor('wifi'), { ssid: 'Hollow Oak Guest', password: 'sourdough-starter' });
    expect(saveActions(s)).toEqual(['save']);
    const req = saveRequest(s, 'save');
    expect(req).toEqual({
      ok: true,
      kind: 'save',
      input: {
        format: 'qr',
        text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;',
        renderOptions: {
          eclevel: 'M',
          barcolor: '000000',
          backgroundcolor: 'FFFFFF',
          quietZone: true,
        },
        name: null,
      },
    });
    expect(saveRequest(s, 'save-as-copy')).toMatchObject({ ok: false });
    expect(saveRequest(newEditor('wifi'), 'save')).toEqual({
      ok: false,
      message: 'Enter some data',
    });
    expect(saveRequest(setName(s, '  Guest Wi-Fi  '), 'save')).toMatchObject({
      input: { name: 'Guest Wi-Fi' },
    });
    expect(formatToRemember(s)).toBeNull();
  });

  it('refuses a payload that does not fit the chosen size', () => {
    const s = setSize(setPayload(newEditor('contact'), VCARD), '1');
    const req = saveRequest(s, 'save');
    expect(req.ok).toBe(false);
  });

  it('edits a created code in place or as a copy', () => {
    const s = setErrorCorrection(
      fill(newEditor('wifi'), { ssid: 'Hollow Oak Guest', password: 'sourdough-starter' }),
      'H'
    );
    const created = buildCreatedCode(
      { ...createdInput(setName(s, 'Shop Wi-Fi')), notes: 'Front till' },
      { id: 'c1', at: NOW.getTime() }
    );
    const e = editorFromCode(created);
    expect(e.mode).toBe('edit-created');
    expect(editorTitle(e)).toBe('Edit code');
    expect(e.type).toBe('wifi');
    expect(e.name).toBe('Shop Wi-Fi');
    expect(e.options).toMatchObject({ eclevel: 'H', quietZone: true });
    expect(e.fields.password).toBe('sourdough-starter');
    expect(saveActions(e)).toEqual(['save', 'save-as-copy']);
    const edited = setField(e, 'password', 'rye-and-spelt');
    expect(saveRequest(edited, 'save')).toMatchObject({ ok: true, kind: 'save', id: 'c1' });
    expect(saveRequest(edited, 'save-as-copy')).toMatchObject({
      ok: true,
      kind: 'save-as-copy',
      sourceId: 'c1',
    });
  });

  it('edits a scanned code only as a copy', () => {
    const code = scannedCode(WIFI_SCAN);
    const e = editorFromCode(code);
    expect(e.mode).toBe('edit-scanned');
    expect(saveActions(e)).toEqual(['save-as-copy']);
    expect(e.payload).toBe(WIFI_SCAN.text);
    expect(e.fields).toEqual({
      ssid: 'Hollow Oak Guest',
      password: 'sourdough-starter',
      security: 'WPA',
      hidden: false,
    });
    expect(e.options.eclevel).toBe('M');
    expect(e.name).toBe('');
    expect(namePlaceholder(e, NOW)).toBe('Hollow Oak Guest');
    expect(saveRequest(e, 'save')).toEqual({ ok: false, message: 'Scanned codes save as a copy' });
    expect(saveRequest(e, 'save-as-copy')).toMatchObject({
      ok: true,
      kind: 'save-as-copy',
      sourceId: 'scan1',
      input: { format: 'qr', text: WIFI_SCAN.text },
    });
  });

  it('turns scanned GS1, UPC-A and binary codes back into editable payloads', () => {
    const gs1 = editorFromCode(scannedCode(GS1_128_SCAN));
    expect(gs1.type).toBe('gs1');
    expect(gs1.format).toBe('gs1-128');
    expect(gs1.payload).toBe('(01)09521234543213(3103)000123(10)ABC123');
    expect(gs1.fields).toMatchObject({
      gtin: '09521234543213',
      batch: 'ABC123',
      more: '(3103)000123',
    });
    const input = createdInput(gs1);
    // A copy encodes exactly what was scanned.
    expect(utf8Decode(encodedBytes(gs1))).toBe(GS1_128_SCAN.text);
    expect(input.text).toBe('(01)09521234543213(3103)000123(10)ABC123');

    const upc = editorFromCode(scannedCode(UPCA_AS_EAN13_SCAN));
    expect(upc.type).toBe('product');
    expect(upc.format).toBe('upca');
    expect(upc.payload).toBe('036000291452');
    expect(renderCode(renderInput(upc)).ok).toBe(true);

    const bin = editorFromCode(scannedCode(BINARY_SCAN));
    expect(bin.type).toBe('bytes');
    expect(bin.payload).toBe('FF FE 00 01 68 65 6C 6C 6F C8');
    expect(Array.from(encodedBytes(bin))).toEqual(Array.from(latin1Encode('ÿþ\u0000\u0001helloÈ')));
  });

  it('starts from a format', () => {
    const s = newEditorForFormat('code128');
    expect(editorTitle(s)).toBe('Code 128');
    expect(s.type).toBe('text');
    expect(newEditorForFormat('gs1-datamatrix').type).toBe('gs1');
    expect(newEditorForFormat('upca').type).toBe('product');
    expect(dataTypeForFormat(getFormat('ean13')!)).toBe('product');
    expect(() => newEditorForFormat('qr-model1')).toThrow();
  });

  it('maps stored content to data types', () => {
    const base = { contentType: 'text' as const, bytes: utf8Encode('x'), text: 'x' };
    expect(dataTypeForCode({ ...base, parsedType: 'url' })).toBe('link');
    expect(dataTypeForCode({ ...base, parsedType: 'mecard' })).toBe('contact');
    expect(dataTypeForCode({ ...base, parsedType: 'bcbp' })).toBe('text');
    expect(dataTypeForCode({ ...base, parsedType: 'gs1', text: '09521234543213' })).toBe('product');
    expect(dataTypeForCode({ ...base, contentType: 'binary', parsedType: 'text' })).toBe('bytes');
  });

  it('keeps fields and payload consistent for every type', () => {
    for (const t of DATA_TYPES) {
      const s = newEditor(t.id);
      expect([t.id, buildPayload(t.id, s.fields)]).toEqual([t.id, '']);
      expect([t.id, parsePayload(t.id, '')?.fields]).toEqual([t.id, s.fields]);
    }
  });
});
