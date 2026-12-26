// "Use current location" (DESIGN.md, "Editor" › "Picker row"): fills Latitude and Longitude.
import { type EditorState, setCoordinates } from '@/core';

import { currentLocation, locationAccess } from './currentLocation';
import { PickerRow } from './PickerRow';
import { usePicker } from './usePicker';

export function CurrentLocationRow({
  update,
  onNotice,
}: {
  update(fn: (s: EditorState) => EditorState): void;
  onNotice(message: string): void;
}) {
  const { state, onPress } = usePicker(async () => {
    try {
      const place = await currentLocation();
      if (place === 'denied') return place;
      if (place) update((s) => setCoordinates(s, place.latitude, place.longitude));
    } catch {
      onNotice('Can’t find your location');
    }
  }, locationAccess);
  return (
    <PickerRow
      icon="location"
      label="Use current location"
      offLabel="Location access is off"
      state={state}
      onPress={onPress}
    />
  );
}
