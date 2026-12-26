// Add for VEVENT codes: the system's event editor, prefilled. On iOS 17+ and Android the
// editor needs no calendar permission; iOS 16 asks once.
import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from 'expo-calendar/legacy';
import { Platform } from 'react-native';

import { calendarEventInput, eventFromText } from './calendarEvent';
import type { ActionResult } from './types';

export async function addEvent(text: string): Promise<ActionResult> {
  const data = eventFromText(text);
  if (!data) return { kind: 'unsupported' };
  const input = calendarEventInput(data, Platform.OS === 'android' ? 'android' : 'ios');
  const present = async (): Promise<ActionResult> => {
    const { action } = await createEventInCalendarAsync(input);
    if (action === 'saved') return { kind: 'done', notice: 'Added to Calendar' };
    if (action === 'canceled' || action === 'deleted') return { kind: 'cancelled' };
    // Android can't tell what the user did.
    return { kind: 'done' };
  };
  try {
    return await present();
  } catch {
    if (Platform.OS !== 'ios') return { kind: 'unsupported' };
    // iOS 17's editor needs no access, and asking here would ask to read every calendar.
    if (parseInt(String(Platform.Version), 10) >= 17) return { kind: 'cancelled' };
  }
  try {
    const { granted } = await requestCalendarPermissionsAsync();
    return granted ? await present() : { kind: 'cancelled' };
  } catch {
    return { kind: 'unsupported' };
  }
}
