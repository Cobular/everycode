// Reads what another app shared into Everycode (expo-sharing), or a .vcf or .ics file opened with
// it, and says what to open for it (DESIGN.md, "Shared into Everycode").
//
// Not expo-sharing's useIncomingShare(): it fetches every shared link to describe it, and this
// app makes no network calls. getSharedPayloads() only hands over what was shared.
import { File, Paths } from 'expo-file-system';
import { clearSharedPayloads, getSharedPayloads, type SharePayload } from 'expo-sharing';
import { Platform } from 'react-native';

import { decodeImport, readShared, type Shared, type SharedItem } from '@/core';
import { holdFileEvents } from '@/create/heldEvents';
import { pendingImportRoute } from '@/create/pendingImport';

import type { Arrival } from './arrivals';

/** What both platforms open the app with once a share is waiting. */
const SHARE_URL = /^[a-z][a-z\d+.-]*:\/\/expo-sharing\b/i;
/** "Open with" hands over the file: on iOS a copy in the app's Inbox. */
const isFileUrl = (url: string) =>
  url.startsWith(Platform.OS === 'android' ? 'content://' : 'file://');

/** A contact with a full-size photo is a few MB; nothing worth a code is larger. */
const FILE_MAX = 20 * 1024 * 1024;
const ITEMS_MAX = 20;

const WHY = {
  nothing: 'Nothing to open',
  unreadable: 'Can’t read that file',
  'no-events': 'No events in that file',
  'too-long': 'Too long for a code',
} satisfies Record<Extract<Shared, { kind: 'none' }>['why'], string>;

/** Reads what `url` brought, or null when it is an ordinary link to a screen. Never rejects. */
export function readIncoming(url: string): Promise<Arrival> | null {
  const items = SHARE_URL.test(url)
    ? sharedItems()
    : isFileUrl(url)
      ? readFile(url).then((item) => [item])
      : null;
  return items && items.then(open).catch(() => ({ notice: WHY.unreadable }));
}

function open(items: readonly SharedItem[]): Arrival {
  const shared = readShared(items);
  if (shared.kind === 'none') return { notice: WHY[shared.why] };
  if (shared.kind === 'events') {
    holdFileEvents(shared.choices);
    return { href: '/editor/events?from=share' };
  }
  const { pathname, params } = pendingImportRoute(shared.target);
  return {
    href: `${pathname}?type=${params.type}&import=${params.import}`,
    ...(shared.contacts ? { notice: `First of ${shared.contacts} contacts` } : {}),
  };
}

async function sharedItems(): Promise<SharedItem[]> {
  const payloads = payloadsNow();
  const items = await Promise.all(payloads.slice(0, ITEMS_MAX).map(readPayload));
  // Read once, and the shared files' copies deleted. Not what was shared meanwhile.
  if (JSON.stringify(payloadsNow()) === JSON.stringify(payloads)) {
    try {
      clearSharedPayloads();
    } catch {
      // Without the share extension's app group there is nothing to clear.
    }
  }
  return items;
}

function payloadsNow(): SharePayload[] {
  try {
    return getSharedPayloads();
  } catch {
    return [];
  }
}

async function readPayload({ shareType, value, mimeType }: SharePayload): Promise<SharedItem> {
  return shareType === 'text' || shareType === 'url'
    ? { text: value, mimeType }
    : readFile(value, mimeType);
}

async function readFile(uri: string, type?: string): Promise<SharedItem> {
  const file = new File(uri);
  const mimeType = type ?? (file.type || undefined);
  // Another app's file is copied first: asking for its size can fetch all of it, on this thread.
  const theirs = Platform.OS === 'android';
  const local = theirs ? new File(Paths.cache, `shared-${Date.now()}-${Math.random()}`) : file;
  try {
    if (theirs) await file.copy(local);
    const text = local.size > FILE_MAX ? '' : await fileText(local);
    return { text, mimeType, file: true };
  } catch {
    return { text: '', mimeType, file: true };
  } finally {
    // iOS copies an opened file into the app's Inbox and leaves it there.
    if (theirs || /\/Inbox\//.test(uri)) remove(local);
  }
}

/**
 * Read natively, as decodeImport takes seconds over a contact with a full-size photo. What is not
 * UTF-8 comes back with U+FFFD in it (Android) or throws (iOS), and is worked out from the bytes.
 */
async function fileText(file: File): Promise<string> {
  const text = await file.text().catch(() => '\ufffd');
  return text.includes('\ufffd') ? decodeImport(await file.bytes()) : text;
}

function remove(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // The system clears caches itself.
  }
}
