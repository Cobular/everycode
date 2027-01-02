import {
  APPLE_CALENDAR,
  APPLE_MAPS_CARD,
  GOOGLE_CALENDAR,
  GOOGLE_CONTACTS,
  IOS_CONTACT,
  OUTLOOK_INVITE,
} from './import-fixtures';
import { importedEditor } from './import';
import { readShared, SHARED_TEXT_MAX, type SharedItem } from './share';

const text = (value: string): SharedItem => ({ text: value, mimeType: 'text/plain' });
const card = (value: string): SharedItem => ({ text: value, mimeType: 'text/x-vcard', file: true });
const ics = (value: string): SharedItem => ({ text: value, mimeType: 'text/calendar', file: true });

/** What the Editor opens with. */
function opened(...items: SharedItem[]) {
  const shared = readShared(items);
  if (shared.kind !== 'code') throw new Error(`Got ${JSON.stringify(shared)}`);
  return importedEditor(shared.target);
}

it('opens what one app sends as a code of its type', () => {
  expect(opened(card(IOS_CONTACT))).toMatchObject({
    type: 'contact',
    fields: { givenName: 'Adaeze', familyName: 'Okafor' },
  });
  expect(opened(ics(OUTLOOK_INVITE))).toMatchObject({
    type: 'event',
    fields: { summary: 'Budget review', location: 'Room 4' },
  });
  expect(opened(card(APPLE_MAPS_CARD)).type).toBe('location');
  // Chrome → Share.
  expect(opened(text('https://hollowoak.example/menu?day=tue#rye'))).toMatchObject({
    type: 'link',
    payload: 'https://hollowoak.example/menu?day=tue#rye',
  });
  // A quote shared from Chrome is about a page, not a link to it.
  const quote = '"Rye is back on Tuesdays"\n https://hollowoak.example/menu#:~:text=Rye%20is';
  expect(opened(text(quote))).toMatchObject({ type: 'text', payload: quote });
  expect(opened(text('WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;;')).type).toBe('wifi');
});

it('lists the events of a file with several, and of several files, first to last', () => {
  const titles = (...items: SharedItem[]) => {
    const shared = readShared(items);
    return shared.kind === 'events' ? shared.choices.map((c) => c.title) : shared.kind;
  };
  expect(titles(ics(GOOGLE_CALENDAR))).toEqual(['Sourdough workshop', 'Another event']);
  expect(titles(ics(APPLE_CALENDAR), ics(OUTLOOK_INVITE))).toEqual([
    'Budget review',
    'Market weekend',
  ]);
  const many = readShared([ics(GOOGLE_CALENDAR), ics(GOOGLE_CALENDAR)]);
  const keys = many.kind === 'events' ? many.choices.map((c) => c.key) : [];
  expect(new Set(keys).size).toBe(4);
  // Some apps give an .ics file no useful type.
  expect(titles({ text: GOOGLE_CALENDAR, mimeType: 'application/ics', file: true })).toHaveLength(
    2
  );
});

it('opens the first of several contacts, and says how many there were', () => {
  expect(readShared([card(GOOGLE_CONTACTS)])).toMatchObject({ kind: 'code', contacts: 2 });
  expect(readShared([card(IOS_CONTACT), card(GOOGLE_CONTACTS)])).toMatchObject({ contacts: 3 });
  expect(readShared([card(IOS_CONTACT)])).not.toHaveProperty('contacts');
  expect(opened(card(IOS_CONTACT), card(GOOGLE_CONTACTS)).fields.familyName).toBe('Okafor');
});

it('passes over what cannot be read for what can', () => {
  expect(opened(card(''), text('orders@hollowoak.example')).type).toBe('email');
  expect(opened(ics('BEGIN:VCALENDAR\r\nEND:VCALENDAR'), card(IOS_CONTACT)).type).toBe('contact');
});

it('takes a page’s link over its title', () => {
  const page = { text: 'https://hollowoak.example/menu', mimeType: 'text/html' };
  for (const items of [
    [text('Menu – Hollow Oak Bakery'), page],
    [page, text('Menu')],
  ]) {
    expect(readShared(items)).toMatchObject({ target: { type: 'link', text: page.text } });
  }
});

it('says why there is nothing to open', () => {
  const why = (...items: SharedItem[]) => {
    const shared = readShared(items);
    return shared.kind === 'none' ? shared.why : shared.kind;
  };
  expect(why()).toBe('nothing');
  expect(why(text('  \n'))).toBe('nothing');
  expect(why(card(''))).toBe('unreadable');
  expect(why(card('Sorry, this contact is not available.'))).toBe('unreadable');
  // A PNG saved as .txt.
  expect(why({ text: '\x89PNG\r\n\x1a\n\0\0\0\rIHDR', mimeType: 'text/plain', file: true })).toBe(
    'unreadable'
  );
  expect(why(ics('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n'))).toBe('no-events');
});

it('turns away text that no format can hold, but not a contact with a photo', () => {
  const loaf = 'Two loaves of rye, please. ';
  const long = loaf.repeat(Math.ceil(SHARED_TEXT_MAX / loaf.length) + 1);
  expect(readShared([text(long)])).toEqual({ kind: 'none', why: 'too-long' });
  expect(readShared([text(`https://hollowoak.example/?q=${'a'.repeat(20_000)}`)])).toEqual({
    kind: 'none',
    why: 'too-long',
  });
  expect(readShared([text(long.slice(0, SHARED_TEXT_MAX))]).kind).toBe('code');
  expect(IOS_CONTACT.length).toBeGreaterThan(SHARED_TEXT_MAX);
  expect(opened(card(IOS_CONTACT)).payload.length).toBeLessThan(1000);
});

it('leaves a photo out before parsing, and nothing after it', () => {
  const photo = `PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQ\r\n${` ${'QSkZJRgABAQAASABIAAD4QBM'.repeat(3)}\r\n`.repeat(40_000)}`;
  const big = IOS_CONTACT.replace('END:VCARD', `item9.${photo}NOTE:Rye on Tuesdays\r\nEND:VCARD`);
  const shared = readShared([card(big)]);
  if (shared.kind !== 'code') throw new Error(shared.kind);
  expect(shared.target.text.length).toBeLessThan(SHARED_TEXT_MAX);
  expect(shared.target.text).toContain('NOTE:Rye on Tuesdays\r\nEND:VCARD');
  // Text that only mentions one keeps every word.
  const recipe = `PHOTO: the crumb\n${'Fold. '.repeat(1500)}`;
  expect(readShared([text(recipe)])).toMatchObject({ target: { text: recipe.trim() } });
});
