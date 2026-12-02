// The Editor modal's own stack: the form, then its Format picker pushed inside the modal.
import { Stack } from 'expo-router';

import { EditorSessionProvider } from '@/create/EditorSession';
import { useNativeHeaderOptions } from '@/ui/TabStack';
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
      </Stack>
    </EditorSessionProvider>
  );
}
