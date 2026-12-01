/**
 * Library presentation logic (DESIGN.md, "Library"): filter chips, search, sorting, the date
 * groups (Today, Yesterday, This week, then months) and each row's secondary line.
 */
import { formatName } from './formats';
import { type Code, displayName } from './model';
import type { ParsedType } from './parsers/types';
import { secondaryLine, typeName } from './secondary-line';

export type LibraryFilterId =
  'all' | 'scanned' | 'created' | 'starred' | 'wifi' | 'links' | 'products';

export interface LibraryFilter {
  id: LibraryFilterId;
  label: string;
  kind?: Code['kind'];
  starred?: boolean;
  types?: readonly ParsedType[];
}

export const LIBRARY_FILTERS: readonly LibraryFilter[] = [
  { id: 'all', label: 'All' },
  { id: 'scanned', label: 'Scanned', kind: 'scanned' },
  { id: 'created', label: 'Created', kind: 'created' },
  { id: 'starred', label: 'Starred', starred: true },
  { id: 'wifi', label: 'Wi-Fi', types: ['wifi'] },
  { id: 'links', label: 'Links', types: ['url'] },
  { id: 'products', label: 'Products', types: ['gs1', 'isbn'] },
];

export function libraryFilter(id: LibraryFilterId): LibraryFilter {
  return LIBRARY_FILTERS.find((f) => f.id === id) ?? LIBRARY_FILTERS[0];
}

export type LibrarySort = 'recent' | 'oldest' | 'name' | 'most-scanned';

/** `<format> · <type>`, plus "created" for created codes (DESIGN.md, "Copy"). */
export function codeSecondaryLine(
  code: Pick<Code, 'format' | 'parsedType' | 'kind' | 'text'>
): string {
  return secondaryLine(
    formatName(code.format),
    typeName(code.parsedType, code.text),
    code.kind === 'created' ? 'created' : ''
  );
}

export function matchesFilter(code: Code, filter: LibraryFilter): boolean {
  if (filter.kind && code.kind !== filter.kind) return false;
  if (filter.starred && !code.starred) return false;
  if (filter.types && !filter.types.includes(code.parsedType)) return false;
  return true;
}

/** Search covers the text, the names and the notes (case-insensitive). */
export function matchesSearch(code: Code, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [code.text, code.name ?? '', code.autoName, code.notes].some((s) =>
    s.toLowerCase().includes(q)
  );
}

export function sortCodes(codes: readonly Code[], sort: LibrarySort): Code[] {
  const list = [...codes];
  switch (sort) {
    case 'oldest':
      return list.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    case 'name':
      return list.sort((a, b) =>
        displayName(a).localeCompare(displayName(b), undefined, { sensitivity: 'base' })
      );
    case 'most-scanned':
      return list.sort((a, b) => b.scanCount - a.scanCount || b.lastUsedAt - a.lastUsedAt);
    default:
      return list.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  }
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * The date group for a time, in the device's local time zone: "Today", "Yesterday",
 * "This week" (the five days before yesterday), then the month ("November", or
 * "November 2025" outside the current year). Future times count as today.
 */
export function dateGroup(at: number, now: Date): string {
  const today = startOfDay(now);
  const day = startOfDay(new Date(at));
  const daysAgo = Math.round((today - day) / 86_400_000);
  if (daysAgo <= 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo < 7) return 'This week';
  const d = new Date(at);
  const month = MONTHS[d.getMonth()];
  return d.getFullYear() === now.getFullYear() ? month : `${month} ${d.getFullYear()}`;
}

export interface CodeGroup<T> {
  title: string;
  items: T[];
}

/** Groups items (already sorted newest first) by `dateGroup`, keeping their order. */
export function groupByDate<T>(
  items: readonly T[],
  at: (item: T) => number,
  now: Date
): CodeGroup<T>[] {
  const groups: CodeGroup<T>[] = [];
  for (const item of items) {
    const title = dateGroup(at(item), now);
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(item);
    else groups.push({ title, items: [item] });
  }
  return groups;
}
