/**
 * The Create tab, the Editor's route and the Format picker (DESIGN.md, "Create", "Editor" and
 * "Format picker"): the pure parts the screens are built on.
 *
 *   editorRoute(params)          /editor?type= | ?format= | ?id= | ?id=&copy=1  → what to open
 *   editorParams(route)          the reverse, for router.push({ pathname: '/editor', params })
 *   duplicateEditor(code)        Create → Made recently → Duplicate
 *   recentCreated(codes)         Create → Made recently
 *   pickerSections(options)      the Format picker's Common list and categories
 */
import { DATA_TYPES, editorFromCode, type DataType, type EditorState } from './editor';
import {
  commonFormats,
  filterFormats,
  formatsByCategory,
  getFormat,
  type FormatEntry,
  type FormatFilter,
} from './formats';
import type { Code } from './model';

// ---------------------------------------------------------------------------------------------
// The Editor's route

/**
 * What the Editor opens, from its route params:
 *
 *   /editor?type=wifi            a new code of a data type (Create → Start with a data type)
 *   /editor?type=contact&import=<id>  the same, filled from a pending import, once
 *                                (src/create/pendingImport; without one it opens empty)
 *   /editor?format=ean13         a new code in a format (Create → Start with a format)
 *   /editor?id=<id>              edit a stored code (Detail → Edit)
 *   /editor?id=<id>&copy=1       a new code starting as a copy of a stored one (Duplicate)
 */
export type EditorRoute =
  | { kind: 'type'; type: DataType; importId?: string }
  | { kind: 'format'; format: string }
  | { kind: 'edit'; id: string }
  | { kind: 'duplicate'; id: string }
  | { kind: 'invalid' };

type RawParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string | undefined =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

const DATA_TYPE_IDS = new Set<string>(DATA_TYPES.map((t) => t.id));

export function editorRoute(params: RawParams): EditorRoute {
  const id = one(params.id);
  if (id) {
    const copy = one(params.copy);
    return copy === '1' || copy === 'true' ? { kind: 'duplicate', id } : { kind: 'edit', id };
  }
  const format = one(params.format);
  if (format) {
    return getFormat(format)?.creatable ? { kind: 'format', format } : { kind: 'invalid' };
  }
  const type = one(params.type);
  if (type && DATA_TYPE_IDS.has(type)) {
    const importId = one(params.import);
    return { kind: 'type', type: type as DataType, ...(importId ? { importId } : {}) };
  }
  return { kind: 'invalid' };
}

/** Route params for an Editor route (the inverse of `editorRoute`). */
export function editorParams(route: Exclude<EditorRoute, { kind: 'invalid' }>): {
  type?: string;
  format?: string;
  id?: string;
  copy?: string;
  import?: string;
} {
  switch (route.kind) {
    case 'type':
      return { type: route.type, ...(route.importId ? { import: route.importId } : {}) };
    case 'format':
      return { format: route.format };
    case 'edit':
      return { id: route.id };
    case 'duplicate':
      return { id: route.id, copy: '1' };
  }
}

/**
 * Duplicate: a new code with everything the stored one has (fields, format, options and
 * name). Saving it adds a new created code and leaves the original alone.
 */
export function duplicateEditor(
  code: Code,
  opts: { now?: Date; quietZone?: boolean } = {}
): EditorState {
  return { ...editorFromCode(code, opts), mode: 'new', sourceId: null, startedFromFormat: false };
}

// ---------------------------------------------------------------------------------------------
// Made recently

export const RECENT_LIMIT = 5;

/** Created codes, most recently saved first. */
export function recentCreated(codes: readonly Code[], limit = RECENT_LIMIT): Code[] {
  return codes
    .filter((c) => c.kind === 'created')
    .sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------------------------
// The Format picker

export interface PickerRow {
  format: FormatEntry;
  /** The name to show ("EAN-13 / UPC-A" in Common, "EAN-13" elsewhere). */
  name: string;
  /** Common rows only: the one-line use. */
  use?: string;
  scan: boolean;
  create: boolean;
  /** The row can be tapped: browsing, it starts an editor; picking, it is a choice. */
  selectable: boolean;
}

export interface PickerSection {
  key: string;
  title: string;
  /** The Common list, drawn with thumbnails. */
  common: boolean;
  rows: PickerRow[];
}

export interface PickerOptions {
  query?: string;
  filter?: FormatFilter;
  /**
   * Picking for the Editor: the formats that can carry its data. Only these are listed.
   * Browsing (Create, Settings): omitted, and every format is listed.
   */
  allowed?: ReadonlySet<string> | readonly string[] | null;
}

function allowedSet(allowed: PickerOptions['allowed']): ReadonlySet<string> | null {
  if (!allowed) return null;
  return allowed instanceof Set ? allowed : new Set(allowed as readonly string[]);
}

/** The formats the picker lists for a filter (and, when picking, the allowed ones). */
export function pickerFormats(options: PickerOptions = {}): FormatEntry[] {
  const allowed = allowedSet(options.allowed);
  return filterFormats(options.query ?? '', options.filter ?? 'all').filter(
    (f) => !allowed || allowed.has(f.id)
  );
}

const row = (f: FormatEntry, common: boolean): PickerRow => ({
  format: f,
  name: common ? (f.common?.name ?? f.name) : f.name,
  ...(common && f.common ? { use: f.common.use } : {}),
  scan: f.scannable,
  create: f.creatable,
  selectable: f.creatable,
});

/**
 * Common first (only while not searching), then every listed format by category, in the
 * registry's category order. Common formats appear in their category too.
 */
export function pickerSections(options: PickerOptions = {}): PickerSection[] {
  const list = pickerFormats(options);
  const ids = new Set(list.map((f) => f.id));
  const sections: PickerSection[] = [];
  if ((options.query ?? '').trim() === '') {
    const common = commonFormats().filter((f) => ids.has(f.id));
    if (common.length > 0) {
      sections.push({
        key: 'common',
        title: 'Common',
        common: true,
        rows: common.map((f) => row(f, true)),
      });
    }
  }
  for (const group of formatsByCategory(list)) {
    sections.push({
      key: group.category,
      title: group.title,
      common: false,
      rows: group.formats.map((f) => row(f, false)),
    });
  }
  return sections;
}

/** The count under the picker's large title: formats listed for the switch, before searching. */
export function pickerCount(options: Omit<PickerOptions, 'query'> = {}): number {
  return pickerFormats({ ...options, query: '' }).length;
}

/** Create → Start with a format: the common formats that can be created, in order. */
export function startFormats(limit = 6): FormatEntry[] {
  return commonFormats()
    .filter((f) => f.creatable)
    .slice(0, limit);
}
