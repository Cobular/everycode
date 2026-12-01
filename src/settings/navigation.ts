// Opening the Settings sheet from other screens (Library's gear, the wide sidebar).
import { type Href, useRouter } from 'expo-router';

export const SETTINGS_HREF = '/settings' satisfies Href;
export const SCAN_FORMATS_HREF = '/settings/formats' satisfies Href;

/** Returns a function that presents the Settings sheet. */
export function useOpenSettings(): () => void {
  const router = useRouter();
  return () => router.push(SETTINGS_HREF);
}
