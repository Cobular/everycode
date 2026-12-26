// Every link the app is opened with comes through here first. A share, or a file opened with
// Everycode, opens the Editor filled in (src/share); any other link goes where it says.
import { type Arrival, deliver } from '@/share/arrivals';
import { readIncoming } from '@/share/readIncoming';

/** How long the splash screen waits for a share. A slower one opens over the app when it is read. */
const LAUNCH_MAX_MS = 1500;

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  const reading = readIncoming(path);
  if (!reading) return path;
  if (initial) return launch(reading);
  // Opened over the current screen by ShareHost: a link would go back to an Editor already open.
  deliver(reading);
  return null;
}

/** The app starts on what was shared, with Scan under it to go back to. */
async function launch(reading: Promise<Arrival>): Promise<string> {
  const slow = new Promise<null>((resolve) => setTimeout(() => resolve(null), LAUNCH_MAX_MS));
  const arrival = await Promise.race([reading, slow]);
  if (!arrival) deliver(reading);
  else if (arrival.notice) deliver(Promise.resolve({ notice: arrival.notice }));
  return arrival?.href ?? '/';
}
