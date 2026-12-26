// A contact from a .vcf file. Web: contactFile.web.ts.
import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';

import { contactFileText } from './contactFileText';

/** The file's vCard, or null when they cancel. Rejects when it holds no contact. */
export async function pickContactFile(): Promise<string | null> {
  const picked = await getDocumentAsync({
    type: ['text/vcard', 'text/x-vcard', 'text/directory'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  try {
    return contactFileText(await file.bytes());
  } finally {
    file.delete();
  }
}

/** Only browsers have files dropped on them. */
export function onContactFileDropped(_listener: (vcard: Promise<string>) => void): () => void {
  return () => {};
}
