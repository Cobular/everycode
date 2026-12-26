// "Choose an event" above the Event fields (DESIGN.md, "Editor" › "Picker row"). It opens the
// list of the device's events; with calendar access off, and on the web, an .ics file.
import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { type EditorState, importPayload } from '@/core';

import { calendarAccess, HAS_CALENDARS, requestCalendarAccess } from './deviceCalendar';
import { pickEventFile } from './eventFile';
import { holdFileEvents } from './heldEvents';
import { PickerRow } from './PickerRow';
import { usePicker } from './usePicker';

export const NO_EVENTS_IN_FILE = 'No events in that file';

/** The rows, for the fields' card to draw as its own: none for the other types. */
export function useEventRows({
  type,
  update,
  onNotice,
}: {
  type: EditorState['type'];
  update(fn: (s: EditorState) => EditorState): void;
  onNotice(message: string): void;
}): ReactElement[] {
  const router = useRouter();
  const event = type === 'event';

  const pickFile = async () => {
    const choices = await pickEventFile().catch(() => []);
    if (!choices) return;
    if (choices.length === 0) onNotice(NO_EVENTS_IN_FILE);
    else if (choices.length === 1) update((s) => importPayload(s, choices[0].text()));
    else {
      holdFileEvents(choices);
      router.push('/editor/events?from=file');
    }
  };
  const pickEvent = async () => {
    if (!(await requestCalendarAccess().catch(() => false))) return 'denied' as const;
    router.push('/editor/events');
  };

  const calendar = usePicker(
    HAS_CALENDARS ? pickEvent : pickFile,
    event && HAS_CALENDARS ? calendarAccess : undefined
  );
  const file = usePicker(pickFile);
  if (!event) return [];

  const rows = [
    <PickerRow
      key="choose-event"
      icon="calendar"
      label="Choose an event"
      offLabel="Calendar access is off"
      {...calendar}
    />,
  ];
  if (calendar.state === 'off') {
    rows.push(<PickerRow key="choose-file" icon="file" label="Choose an .ics file" {...file} />);
  }
  return rows;
}
