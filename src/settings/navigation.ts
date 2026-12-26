// Opening Settings from other screens (Library's gear, the wide sidebar).
import { type Href, useRouter } from 'expo-router';

export const SETTINGS_HREF = '/settings' satisfies Href;
export const SCAN_FORMATS_HREF = '/settings/formats' satisfies Href;

/** Returns a function that opens Settings. */
export function useOpenSettings(): () => void {
  const router = useRouter();
  return () => router.push(SETTINGS_HREF);
}
