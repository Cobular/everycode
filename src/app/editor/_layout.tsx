// The Editor modal's own stack: the form, then its Format picker pushed inside the modal.
import { Stack } from 'expo-router';

import { EditorSessionProvider } from '@/create/EditorSession';
import { useTheme } from '@/ui/theme';

export default function EditorLayout() {
  const { colors } = useTheme();
  return (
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
          options={{
            headerShown: true,
            title: '',
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.accentText,
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
      </Stack>
    </EditorSessionProvider>
  );
}
