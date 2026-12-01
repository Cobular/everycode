// Settings → About → Supported formats: the Format picker, for reading only.
import { Stack } from 'expo-router';

import { FormatPicker } from '@/create/FormatPicker';

export default function SupportedFormats() {
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <FormatPicker />
    </>
  );
}
