/**
 * What another app shared into Everycode, or a file opened with it, as something to open:
 * one code for the Editor, a list of events to choose from, or the reason there is nothing.
 */
import { type EventChoice, fileEventChoices } from './event-choices';
import { importTarget, type ImportTarget } from './import';

export interface SharedItem {
  text: string;
  mimeType?: string;
  /** The text is a file's. A file that could not be read has none. */
  file?: boolean;
}

export type Shared =
  /** `contacts` is how many there were to choose from; the first one is opened. */
  | { kind: 'code'; target: ImportTarget; contacts?: number }
  | { kind: 'events'; choices: EventChoice[] }
  | { kind: 'none'; why: 'nothing' | 'unreadable' | 'no-events' | 'too-long' };

/** Longer text fits no format, even as digits alone, and would only slow the Editor down. */
export const SHARED_TEXT_MAX = 10_000;

const isCalendar = (mimeType = '') => /calendar|\bics\b/i.test(mimeType);
const isCard = (mimeType = '') => /vcard|directory/i.test(mimeType);

/**
 * A card or calendar without the photos and files inside it. No code has them, and a full-size
 * photo is seconds of parsing. Line by line: one pattern over so many folded lines is too deep.
 */
function withoutMedia(text: string): string {
  if (text.length < SHARED_TEXT_MAX || !/^[ \t]*BEGIN:V/im.test(text)) return text;
  let kept = '';
  let dropping = false;
  for (let at = 0; at < text.length;) {
    const end = text.indexOf('\n', at) + 1 || text.length;
    const folded = text[at] === ' ' || text[at] === '\t';
    if (!folded) {
      dropping = /^(?:[\w-]+\.)?(?:PHOTO|LOGO|SOUND|KEY|ATTACH)[;:]/i.test(text.slice(at, at + 80));
    }
    if (!dropping) kept += text.slice(at, end);
    at = end;
  }
  return kept;
}

export function readShared(items: readonly SharedItem[]): Shared {
  const found = items
    .filter((item) => item.text.trim() !== '' && !item.text.includes('\0'))
    .map((item) => {
      const text = withoutMedia(item.text);
      return { ...item, text, target: importTarget(text, item.mimeType) };
    });
  if (found.length === 0) {
    return { kind: 'none', why: items.some((item) => item.file) ? 'unreadable' : 'nothing' };
  }

  // Several files, or one with several events, are one list.
  const choices = found
    .filter(({ target, mimeType }) => target.type === 'event' || isCalendar(mimeType))
    .flatMap(({ text }, i) => fileEventChoices(text).map((c) => ({ ...c, key: `${i}-${c.key}` })))
    .sort((a, b) => (a.start || 0) - (b.start || 0));
  if (choices.length > 1) return { kind: 'events', choices };

  // The first that is what it says it is: a calendar without events is no code. A page can come
  // with its title, which is only text.
  const usable = found.filter(
    ({ target, mimeType }) => target.type !== 'text' || !(isCalendar(mimeType) || isCard(mimeType))
  );
  const first = usable.find(({ target }) => target.type !== 'text') ?? usable[0];
  if (!first) {
    return { kind: 'none', why: isCalendar(found[0].mimeType) ? 'no-events' : 'unreadable' };
  }
  const { target } = first;
  if (target.type === 'contact') {
    const contacts = found
      .filter((item) => item.target.type === 'contact')
      .reduce((n, { text }) => n + (text.match(/^BEGIN:VCARD\s*$/gim)?.length || 1), 0);
    return { kind: 'code', target, ...(contacts > 1 ? { contacts } : {}) };
  }
  // Contacts and events are rebuilt from what a code needs, so only other text can be too long.
  if (target.type !== 'event' && target.text.length > SHARED_TEXT_MAX) {
    return { kind: 'none', why: 'too-long' };
  }
  return { kind: 'code', target };
}
