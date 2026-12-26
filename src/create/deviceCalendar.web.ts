// Browsers have no calendars to read: "Choose an event" opens an .ics file instead.
import type { EventChoice } from '@/core';

import type { PickerAccess } from './usePicker';

export const HAS_CALENDARS = false;

export const calendarAccess: PickerAccess = { status: async () => 'granted' };

export async function requestCalendarAccess(): Promise<boolean> {
  return false;
}

export async function deviceEvents(_now: Date): Promise<EventChoice[]> {
  return [];
}
