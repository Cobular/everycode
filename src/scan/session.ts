/**
 * What the Scan screen shows and saves as codes come and go (DESIGN.md, "Scan"): the single
 * result card, the several-codes list, and the batch tray. Pure: the screen feeds it frames
 * and photos, and performs the saves, haptics and navigation it asks for.
 */
import { toHex } from '@/core/bytes';
import { formatIdForScan, formatName } from '@/core/formats';
import { codeIdentity } from '@/core/identity';
import { type Code, scannedCodeFields, type ScanSource } from '@/core/model';
import { parseContent } from '@/core/parsers';
import type { ParsedContent, ParsedType } from '@/core/parsers/types';
import type { ScanResult } from '@/core/scan-result';
import { secondaryLine, typeName } from '@/core/secondary-line';

/** A code read by the camera or from a photo, ready to show. */
export interface SeenCode {
  /** Same format and same bytes: the same code (DESIGN.md, "Merge repeats"). */
  key: string;
  result: ScanResult;
  /** Registry format id. */
  format: string;
  formatName: string;
  parsedType: ParsedType;
  typeName: string;
  /** The automatic name. */
  name: string;
  /** `<format> · <type>`. */
  secondary: string;
  parsed: ParsedContent;
  /** The library's identity for it (core/identity), to tell it from the codes saved before. */
  identity: string;
  /** As the library stores it, so its thumbnail is drawn the same. */
  contentType: Code['contentType'];
}

/** A cheap key for a reader result: zxing's format name and the payload bytes. */
export function resultKey(result: ScanResult): string {
  return `${result.format}:${toHex(result.bytes, '')}`;
}

export function describeResult(result: ScanResult, now = new Date()): SeenCode {
  const fields = scannedCodeFields(result, now);
  const parsed = parseContent({
    text: result.text,
    bytes: result.bytes,
    contentType: fields.contentType,
    format: fields.format,
    symbologyIdentifier: result.symbologyIdentifier,
    now,
  });
  const name = formatName(fields.format);
  const type = typeName(parsed.type, result.text);
  return {
    key: resultKey(result),
    result,
    format: formatIdForScan(result),
    formatName: name,
    parsedType: parsed.type,
    typeName: type,
    name: fields.autoName,
    secondary: secondaryLine(name, type),
    parsed,
    identity: codeIdentity(fields.format, fields.bytes),
    contentType: fields.contentType,
  };
}

/**
 * Describes results, reusing earlier descriptions of the same code: the camera reports the
 * same codes many times a second.
 */
export function createDescriber(limit = 64) {
  const cache = new Map<string, SeenCode>();
  return (result: ScanResult): SeenCode => {
    const key = resultKey(result);
    const hit = cache.get(key);
    if (hit) {
      // Keep the latest reading (position, orientation) with the cached description.
      return hit.result === result ? hit : { ...hit, result };
    }
    const seen = describeResult(result);
    cache.set(key, seen);
    if (cache.size > limit) cache.delete(cache.keys().next().value!);
    return seen;
  };
}

export type ResultCard =
  | { kind: 'single'; code: SeenCode; source: ScanSource }
  | { kind: 'multi'; codes: SeenCode[]; selected: number; source: ScanSource };

export interface TrayEntry {
  code: SeenCode;
  /** Times this code was read in this batch (the ×N counter). */
  count: number;
}

/**
 * How long a code the camera reads on its own waits before it is saved (single mode). The
 * codes on a sheet come into focus one by one, so the first one read may turn out to be one
 * of several.
 */
export const SETTLE_MS = 300;

export interface ScanSession {
  batch: boolean;
  /** Keys of the codes in the camera frame right now. */
  visible: string[];
  card: ResultCard | null;
  /** Batch tray, newest first. */
  tray: TrayEntry[];
  /**
   * A code the camera read on its own, saved at `at` unless another code joins it first;
   * saved at once if it leaves sooner.
   */
  pending: { code: SeenCode; at: number } | null;
}

export interface ReceiveResult {
  session: ScanSession;
  /** Codes that just appeared: one haptic tick (and sound) if any. */
  fresh: SeenCode[];
  /** Codes to save to the library now. */
  save: SeenCode[];
}

export function createSession(batch: boolean): ScanSession {
  return { batch, visible: [], card: null, tray: [], pending: null };
}

const keysOf = (card: ResultCard | null): string[] =>
  !card ? [] : card.kind === 'single' ? [card.code.key] : card.codes.map((c) => c.key);

/**
 * Takes the codes in a camera frame (`source` 'camera'), or every code in a photo or pasted
 * image (each of which counts as newly seen).
 *
 * - Batch: every code that appears is saved and counted in the tray.
 * - Single, one code: it becomes the result card and is saved. From the camera it is saved
 *   once it has been on its own for SETTLE_MS (or has left), so that the first of several
 *   codes coming into focus is not saved by itself.
 * - Single, several codes: the card lists them, nothing is saved until Open or Save all.
 *   While that list is up, frames that show only codes already on it leave it alone, so a
 *   code briefly lost does not replace the list. When a new code joins, the codes already
 *   listed keep their place.
 */
export function receive(
  session: ScanSession,
  codes: readonly SeenCode[],
  source: ScanSource,
  now = Date.now()
): ReceiveResult {
  const live = source === 'camera';
  const before = new Set(live ? session.visible : []);
  const unique = dedupeByKey(codes);
  const fresh = unique.filter((c) => !before.has(c.key));
  const visible = live ? unique.map((c) => c.key) : session.visible;
  const { pending, saved } = live
    ? followPending(session.pending, unique, now)
    : { pending: session.pending, saved: [] };
  const next: ScanSession = { ...session, visible, pending };

  if (unique.length === 0) return { session: next, fresh: [], save: saved };

  if (session.batch) {
    let tray = session.tray;
    for (const code of fresh) {
      const at = tray.findIndex((e) => e.code.key === code.key);
      if (at >= 0) {
        const entry = { code, count: tray[at]!.count + 1 };
        tray = [entry, ...tray.slice(0, at), ...tray.slice(at + 1)];
      } else {
        tray = [{ code, count: 1 }, ...tray];
      }
    }
    return { session: { ...next, tray }, fresh, save: [...saved, ...fresh] };
  }

  const shown = new Set(keysOf(session.card));
  const allShown = unique.every((c) => shown.has(c.key));

  if (live && session.card?.kind === 'multi' && allShown) {
    return { session: next, fresh, save: saved };
  }

  if (unique.length === 1) {
    const code = unique[0]!;
    const same = session.card?.kind === 'single' && session.card.code.key === code.key;
    const card: ResultCard = { kind: 'single', code, source };
    if (fresh.length === 0 && same) return { session: { ...next, card }, fresh, save: saved };
    if (!live) return { session: { ...next, card }, fresh, save: [...saved, code] };
    return {
      session: { ...next, card, pending: { code, at: now + SETTLE_MS } },
      fresh,
      save: saved,
    };
  }

  // Codes already on the card keep their place, and so their numbers; new ones follow.
  const place = new Map([...shown].map((key, i) => [key, i]));
  const listed = [...unique].sort(
    (a, b) => (place.get(a.key) ?? place.size) - (place.get(b.key) ?? place.size)
  );
  const previous =
    session.card?.kind === 'multi' ? session.card.codes[session.card.selected]?.key : undefined;
  const selected = Math.max(
    0,
    listed.findIndex((c) => c.key === previous)
  );
  return {
    session: { ...next, card: { kind: 'multi', codes: listed, selected, source } },
    fresh,
    save: saved,
  };
}

/** What becomes of the code waiting to be saved, given the codes in a camera frame. */
function followPending(
  pending: ScanSession['pending'],
  unique: readonly SeenCode[],
  now: number
): { pending: ScanSession['pending']; saved: SeenCode[] } {
  if (!pending) return { pending, saved: [] };
  const here = unique.some((c) => c.key === pending.code.key);
  // One of several after all: they are listed, and none is saved until asked.
  if (here && unique.length > 1) return { pending: null, saved: [] };
  if (here && now < pending.at) return { pending, saved: [] };
  // On its own long enough, or gone: a scan of its own.
  return { pending: null, saved: [pending.code] };
}

/**
 * Saves the code waiting to be saved once its time has come, though no frame has come since
 * (the camera stopped). `now` Infinity saves it at once.
 */
export function settle(
  session: ScanSession,
  now = Date.now()
): { session: ScanSession; save: SeenCode[] } {
  const pending = session.pending;
  if (!pending || now < pending.at) return { session, save: [] };
  return { session: { ...session, pending: null }, save: [pending.code] };
}

/** These codes were saved by hand (Save, Details, Add label): none waits to be saved again. */
export function markSaved(session: ScanSession, keys: readonly string[]): ScanSession {
  const pending = session.pending;
  if (!pending || !keys.includes(pending.code.key)) return session;
  return { ...session, pending: null };
}

function dedupeByKey(codes: readonly SeenCode[]): SeenCode[] {
  const seen = new Set<string>();
  return codes.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));
}

/** Selects a code in the several-codes list (by its index on the list). */
export function selectCode(session: ScanSession, index: number): ScanSession {
  const card = session.card;
  if (card?.kind !== 'multi' || index < 0 || index >= card.codes.length) return session;
  return { ...session, card: { ...card, selected: index } };
}

/** Selects the code with this key, if it is on the list. */
export function selectKey(session: ScanSession, key: string): ScanSession {
  const card = session.card;
  if (card?.kind !== 'multi') return session;
  return selectCode(
    session,
    card.codes.findIndex((c) => c.key === key)
  );
}

/**
 * Turns batch mode on or off. Either way the card and the tray start empty; settle the code
 * waiting to be saved first.
 */
export function setBatch(session: ScanSession, batch: boolean): ScanSession {
  if (session.batch === batch) return session;
  return { batch, visible: session.visible, card: null, tray: [], pending: null };
}

/** Batch "Done": empties the tray. */
export function finishBatch(session: ScanSession): ScanSession {
  return { ...session, tray: [] };
}

/** Puts the card away. */
export function dismissCard(session: ScanSession): ScanSession {
  return { ...session, card: null };
}

/** The number shown on a code's outline when several are in frame (1-based), or null. */
export function outlineNumber(session: ScanSession, key: string): number | null {
  const card = session.card;
  if (session.batch || card?.kind !== 'multi') return null;
  const i = card.codes.findIndex((c) => c.key === key);
  return i >= 0 ? i + 1 : null;
}

/** True when the outline with this key is the selected one on the several-codes list. */
export function isSelected(session: ScanSession, key: string): boolean {
  const card = session.card;
  return card?.kind === 'multi' && card.codes[card.selected]?.key === key;
}
