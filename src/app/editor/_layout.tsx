// The Editor modal's own stack: the form, then its Format picker pushed inside the modal,
// and the events to choose from as a sheet over it.
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { EditorSessionProvider } from '@/create/EditorSession';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { useTheme } from '@/ui/theme';

export default function EditorLayout() {
  const { colors } = useTheme();
  const header = useNativeHeaderOptions();
  return (
    // A sheet has its own safe area: centred on an open iPhone Duo it is clear of the rail, and
    // on a folded one it runs under it.
    <SafeAreaProvider>
      <EditorSessionProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen
            name="formats"
            options={{ ...header, headerShown: true, title: 'Formats' }}
          />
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
    </SafeAreaProvider>
  );
}
