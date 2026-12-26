// The device's calendars, for "Choose an event" (expo-calendar on iOS and Android). Read only,
// and only once access is given. Web has no calendars: deviceCalendar.web.ts.
import {
  EntityTypes,
  getCalendarPermissions,
  getCalendars,
  listEvents,
  requestCalendarPermissions,
} from 'expo-calendar';
import { PermissionsAndroid, Platform } from 'react-native';

import { deviceEventChoice, type EventChoice, eventRanges } from '@/core';

import type { PickerAccess } from './usePicker';

const ANDROID = Platform.OS === 'android';
// expo-calendar asks Android for reading and writing together; the app only reads.
const READ = 'android.permission.READ_CALENDAR';

export const HAS_CALENDARS = true;

/** Android says that it won't ask again only in answer to asking. */
let refusedForGood = false;

export const calendarAccess: PickerAccess = {
  async status() {
    if (ANDROID) {
      if (await PermissionsAndroid.check(READ)) {
        refusedForGood = false;
        return 'granted';
      }
      return refusedForGood ? 'off' : 'ask';
    }
    const { granted, canAskAgain } = await getCalendarPermissions();
    return granted ? 'granted' : canAskAgain ? 'ask' : 'off';
  },
};

/** Asks for access if it has to. */
export async function requestCalendarAccess(): Promise<boolean> {
  if (!ANDROID) return (await requestCalendarPermissions()).granted;
  const answer = await PermissionsAndroid.request(READ);
  refusedForGood = answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
  return answer === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Every event in the calendars the person has turned on, one for each time it repeats. `show` gets
 * what has been read so far: a busy year takes Android seconds, so the coming month is first.
 */
export async function readDeviceEvents(
  now: Date,
  signal: AbortSignal,
  show: (events: EventChoice[]) => void
): Promise<void> {
  const calendars = new Map((await getCalendars(EntityTypes.EVENT)).map((c) => [c.id, c]));
  // With no calendars named, expo-calendar would look in all of them.
  if (calendars.size === 0) return;
  // By event and start: one that runs over the edge of a range is in both.
  const read = new Map<string, EventChoice>();
  for (const { from, to } of eventRanges(now)) {
    if (signal.aborted) return;
    for (const event of await listEvents([...calendars.keys()], from, to)) {
      const key = `${event.id} ${String(event.startDate)}`;
      if (event.status === 'canceled' || read.has(key)) continue;
      const calendar = calendars.get(event.calendarId);
      read.set(
        key,
        deviceEventChoice(event, ANDROID ? 'android' : 'ios', {
          key,
          color: calendar?.color,
          calendar: calendar?.title,
        })
      );
    }
    if (!signal.aborted) show([...read.values()]);
  }
}
