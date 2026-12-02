import { buildCreatedCode, matchesSearch } from '@/core';

import {
  filterListing,
  isSectionPath,
  type KeyPress,
  neighbourAfterRemoval,
  searchListing,
  sectionForPath,
  stepSelection,
  wideKeyCommand,
} from './model';

// Library ids as the store makes them (random UUIDs).
const IDS = [
  '0b6f3c1e-7d1a-4c55-9a0e-2f1b8d7c6a01',
  '5c2e9a4b-13f8-4e2d-b6a7-9d0c1e2f3a42',
  'e8d7c6b5-a4f3-4e21-8d0c-b9a8f7e6d503',
];

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  target: 'list',
  ...extra,
});

describe('sectionForPath', () => {
  it('maps the tab routes to sections', () => {
    expect(sectionForPath('/')).toBe('scan');
    expect(sectionForPath('')).toBe('scan');
    expect(sectionForPath('/library')).toBe('library');
    expect(sectionForPath('/library/')).toBe('library');
    expect(sectionForPath('/create')).toBe('create');
  });
});

describe('isSectionPath', () => {
  it('is true for the tab routes and false for screens over the shell', () => {
    expect(isSectionPath('/')).toBe(true);
    expect(isSectionPath('/library/')).toBe(true);
    expect(isSectionPath('/create')).toBe(true);
    expect(isSectionPath('/editor')).toBe(false);
    expect(isSectionPath('/settings')).toBe(false);
    expect(isSectionPath('/show/5c2e9a4b-13f8-4e2d-b6a7-9d0c1e2f3a42')).toBe(false);
  });
});

describe('stepSelection', () => {
  it('moves down and up and stops at the ends', () => {
    expect(stepSelection(IDS, IDS[0]!, 1)).toBe(IDS[1]);
    expect(stepSelection(IDS, IDS[1]!, -1)).toBe(IDS[0]);
    expect(stepSelection(IDS, IDS[2]!, 1)).toBe(IDS[2]);
    expect(stepSelection(IDS, IDS[0]!, -1)).toBe(IDS[0]);
  });

  it('starts from the top (down) or the bottom (up) when nothing in the list is selected', () => {
    expect(stepSelection(IDS, null, 1)).toBe(IDS[0]);
    expect(stepSelection(IDS, null, -1)).toBe(IDS[2]);
    expect(stepSelection(IDS, 'deleted-elsewhere', 1)).toBe(IDS[0]);
    expect(stepSelection([], null, 1)).toBeNull();
  });
});

describe('neighbourAfterRemoval', () => {
  it('prefers the next code, then the previous one', () => {
    expect(neighbourAfterRemoval(IDS, IDS[0]!)).toBe(IDS[1]);
    expect(neighbourAfterRemoval(IDS, IDS[1]!)).toBe(IDS[2]);
    expect(neighbourAfterRemoval(IDS, IDS[2]!)).toBe(IDS[1]);
    expect(neighbourAfterRemoval([IDS[0]!], IDS[0]!)).toBeNull();
    expect(neighbourAfterRemoval(IDS, 'not-listed')).toBeNull();
  });
});

describe('filterListing', () => {
  const wifi = buildCreatedCode(
    { format: 'qr', text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;' },
    { id: IDS[0]!, at: Date.UTC(2026, 11, 1) }
  );

  it('keeps a filter that lists the saved code', () => {
    expect(filterListing(wifi, 'all')).toBe('all');
    expect(filterListing(wifi, 'created')).toBe('created');
    expect(filterListing(wifi, 'wifi')).toBe('wifi');
    expect(filterListing({ ...wifi, starred: true }, 'starred')).toBe('starred');
  });

  it('falls back to All when the filter would hide the saved code', () => {
    expect(filterListing(wifi, 'scanned')).toBe('all');
    expect(filterListing(wifi, 'starred')).toBe('all');
    expect(filterListing(wifi, 'links')).toBe('all');
    expect(filterListing(wifi, 'products')).toBe('all');
  });
});

describe('searchListing', () => {
  const wifi = buildCreatedCode(
    {
      format: 'qr',
      text: 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;',
      name: 'Visitor Wi-Fi',
      notes: 'Router in the attic',
    },
    { id: IDS[0]!, at: Date.UTC(2026, 11, 1) }
  );

  it('clears a search for the old name when an edited code no longer matches', () => {
    const search = 'visitor';
    expect(matchesSearch(wifi, search)).toBe(true);
    const saved = { ...wifi, name: 'Guest network' };
    expect(matchesSearch(saved, search)).toBe(false);

    const next = searchListing(saved, search);
    expect(next).toBe('');
    expect([saved].filter((code) => matchesSearch(code, next))).toEqual([saved]);
  });

  it('keeps matching name, automatic name, payload and notes searches unchanged', () => {
    for (const search of [' VISITOR ', 'Hollow Oak', 'T:WPA;', 'ATTIC', '']) {
      expect(searchListing(wifi, search)).toBe(search);
    }
  });
});

describe('wideKeyCommand', () => {
  it('searches on ⌘F and Ctrl+F, even from a text field', () => {
    expect(wideKeyCommand(press('f', { metaKey: true }))).toBe('search');
    expect(wideKeyCommand(press('F', { ctrlKey: true }))).toBe('search');
    expect(wideKeyCommand(press('f', { metaKey: true, target: 'text' }))).toBe('search');
    expect(wideKeyCommand(press('f', { metaKey: true, shiftKey: true }))).toBeNull();
    expect(wideKeyCommand(press('f'))).toBeNull();
  });

  it('moves with the arrow keys from the list and the search field, not other fields', () => {
    expect(wideKeyCommand(press('ArrowDown'))).toBe('next');
    expect(wideKeyCommand(press('ArrowUp'))).toBe('previous');
    expect(wideKeyCommand(press('ArrowDown', { target: 'search' }))).toBe('next');
    expect(wideKeyCommand(press('ArrowDown', { target: 'control' }))).toBe('next');
    expect(wideKeyCommand(press('ArrowDown', { target: 'text' }))).toBeNull();
    expect(wideKeyCommand(press('ArrowDown', { shiftKey: true }))).toBeNull();
    expect(wideKeyCommand(press('ArrowUp', { metaKey: true }))).toBeNull();
  });

  it('opens Show code on Enter only from the list', () => {
    expect(wideKeyCommand(press('Enter'))).toBe('show');
    expect(wideKeyCommand(press('Enter', { target: 'search' }))).toBeNull();
    expect(wideKeyCommand(press('Enter', { target: 'control' }))).toBeNull();
    expect(wideKeyCommand(press('Enter', { target: 'text' }))).toBeNull();
  });
});
