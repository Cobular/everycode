// Add for VEVENT codes on the web: downloads an .ics for the system to open.
import { icsFile } from './calendarEvent';
import { downloadText } from './download';
import type { ActionResult } from './types';

export async function addEvent(text: string): Promise<ActionResult> {
  const file = icsFile(text);
  if (!file) return { kind: 'unsupported' };
  downloadText(file.name, file.contents, 'text/calendar');
  return { kind: 'done' };
}
