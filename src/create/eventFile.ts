// The events in an .ics file the person picks. No permission, and nothing leaves the device.
// Web: eventFile.web.ts.
import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { decodeImport, type EventChoice, fileEventChoices } from '@/core';

/** iOS knows an .ics by its type; Android apps save them under several. */
const TYPES =
  Platform.OS === 'ios'
    ? ['text/calendar']
    : ['text/calendar', 'text/x-vcalendar', 'application/ics', 'application/octet-stream'];

/** Null when the person cancels; empty when the file has no events. */
export async function pickEventFile(): Promise<EventChoice[] | null> {
  const picked = await getDocumentAsync({
    type: TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  const copy = new File(asset.uri);
  try {
    return fileEventChoices(decodeImport(await copy.bytes()));
  } finally {
    copy.delete();
  }
}
