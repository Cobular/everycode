// Reads what another app shared into Everycode (expo-sharing), or a file opened with it, and says what to open for it (DESIGN.md, "Shared into Everycode").
//
// Not expo-sharing's useIncomingShare(): it fetches every shared link to describe it, and this
// app makes no network calls. getSharedPayloads() only hands over what was shared.
import { File, Paths } from 'expo-file-system';
import { clearSharedPayloads, getSharedPayloads, type SharePayload } from 'expo-sharing';
import { Platform } from 'react-native';

import { decodeImport, readShared, type Shared, type SharedItem } from '@/core';
import { holdFileEvents } from '@/create/heldEvents';
import { pendingImportRoute } from '@/create/pendingImport';
import { holdSharedImages, SHARED_COPY } from '@/scan/sharedImages';
import type { OpenedImage } from '@/scan/types';

import { imageSize } from '../../modules/zxing';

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

/** An image is only opened here; its codes are read on /shared. Without a size, it can't be. */
type Item = SharedItem | { image: OpenedImage };
const isImage = (item: Item): item is { image: OpenedImage } => 'image' in item;

/** Reads what `url` brought, or null when it is an ordinary link to a screen. Never rejects. */
export function readIncoming(url: string): Promise<Arrival> | null {
  const reading = SHARE_URL.test(url)
    ? sharedItems()
    : isFileUrl(url)
      ? readFile(url).then((item) => ({ items: [item], total: 1 }))
      : null;
  return reading && reading.then(open).catch(() => ({ notice: WHY.unreadable }));
}

function open({ items, total }: { items: readonly Item[]; total: number }): Arrival {
  const images = items.filter(isImage).map(({ image }) => image);
  if (images.length > 0) {
    if (images.every(({ width }) => !width)) return { notice: WHY.unreadable };
    holdSharedImages(images);
    return {
      href: '/shared',
      ...(total > items.length ? { notice: `First ${items.length} of ${total} images` } : {}),
    };
  }
  const shared = readShared(items.filter((item): item is SharedItem => !isImage(item)));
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

async function sharedItems(): Promise<{ items: Item[]; total: number }> {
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
  return { items, total: payloads.length };
}

function payloadsNow(): SharePayload[] {
  try {
    return getSharedPayloads();
  } catch {
    return [];
  }
}

async function readPayload({ shareType, value, mimeType }: SharePayload): Promise<Item> {
  return shareType === 'text' || shareType === 'url'
    ? { text: value, mimeType }
    : readFile(value, mimeType ?? (shareType === 'image' ? 'image/*' : undefined));
}

async function readFile(uri: string, type?: string): Promise<Item> {
  const file = new File(uri);
  const mimeType = type ?? (file.type || undefined);
  if (mimeType?.startsWith('image/')) return readImage(file);
  // Another app's file is copied first: asking for its size can fetch all of it, on this thread.
  const theirs = Platform.OS === 'android';
  const local = theirs ? ownFile() : file;
  try {
    if (theirs) await file.copy(local);
    const text = local.size > FILE_MAX ? '' : await fileText(local);
    return { text, mimeType, file: true };
  } catch {
    return { text: '', mimeType, file: true };
  } finally {
    if (theirs || isInbox(uri)) remove(local);
  }
}

/** A copy of the image, which stays while it is on screen. */
async function readImage(file: File): Promise<Item> {
  const image = ownFile();
  try {
    await file.copy(image);
    return { image: { uri: image.uri, ...(await imageSize(image.uri)) } };
  } catch {
    return { image: { uri: image.uri, width: 0, height: 0 } };
  } finally {
    if (isInbox(file.uri)) remove(file);
  }
}

const ownFile = () => new File(Paths.cache, `${SHARED_COPY}${Date.now()}-${Math.random()}`);
/** iOS copies an opened file into the app's Inbox and leaves it there. */
const isInbox = (uri: string) => /\/Inbox\//.test(uri);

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
