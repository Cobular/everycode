// The Editor modal's own stack: the form, then its Format picker pushed inside the modal,
// and the events to choose from as a sheet over it.
import { Stack } from 'expo-router';

import { EditorSessionProvider } from '@/create/EditorSession';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { useTheme } from '@/ui/theme';

export default function EditorLayout() {
  const { colors } = useTheme();
  const header = useNativeHeaderOptions();
  return (
    <EditorSessionProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="formats" options={{ ...header, headerShown: true, title: 'Formats' }} />
        <Stack.Screen
          name="events"
          options={{
            ...header,
            headerShown: NATIVE_HEADER,
            title: 'Events',
            presentation: NATIVE_HEADER ? 'modal' : 'card',
          }}
        />
      </Stack>
    </EditorSessionProvider>
  );
}
