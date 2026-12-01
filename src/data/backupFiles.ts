// Settings → Library on iOS and Android: the JSON backup goes out through the share sheet
// and comes back through the document picker. Web: backupFiles.web.ts.
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Writes the backup to a cache file and opens the share sheet for it. */
export async function shareBackupFile(name: string, json: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(json);
  await shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: name,
  });
}

/** Lets the user pick a backup file; its text, or null if they cancel. */
export async function pickBackupText(): Promise<string | null> {
  const picked = await getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  return new File(asset.uri).text();
}
