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

import { deviceEventChoice, type EventChoice, eventRange } from '@/core';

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

/** Every event in the calendars the person has turned on, one for each time it repeats. */
export async function deviceEvents(now: Date): Promise<EventChoice[]> {
  const calendars = new Map((await getCalendars(EntityTypes.EVENT)).map((c) => [c.id, c]));
  if (calendars.size === 0) return [];
  const { from, to } = eventRange(now);
  const events = await listEvents([...calendars.keys()], from, to);
  return events.flatMap((event, i) => {
    if (event.status === 'canceled') return [];
    const calendar = calendars.get(event.calendarId);
    return deviceEventChoice(event, ANDROID ? 'android' : 'ios', {
      key: String(i),
      color: calendar?.color,
      calendar: calendar?.title,
    });
  });
}
