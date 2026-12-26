// "Choose an event" (src/create/useEventRows). Params:
//   /editor/events            the device's events
//   /editor/events?from=file  the events of the .ics file just picked
import { useLocalSearchParams } from 'expo-router';

import { EventPicker } from '@/create/EventPicker';

export default function EditorEventPicker() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <EventPicker fromFile={from === 'file'} />;
}
