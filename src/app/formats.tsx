// Create → Browse all formats: every format. Picking one that can be created starts the Editor
// in that format (/editor?format=<id>), in place of this screen.
import { Stack, useRouter } from 'expo-router';

import { FormatPicker } from '@/create/FormatPicker';
import { useNativeHeaderOptions } from '@/ui/TabStack';

export default function BrowseFormats() {
  const router = useRouter();
  const header = useNativeHeaderOptions();
  return (
    <>
      <Stack.Screen options={{ ...header, headerShown: true, title: 'Formats' }} />
      <FormatPicker
        onPick={(format) => router.replace({ pathname: '/editor', params: { format } })}
      />
    </>
  );
}
