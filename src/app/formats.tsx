// Create → Browse all formats: every format. Picking one that can be created starts the Editor
// in that format (/editor?format=<id>), in place of this screen.
import { Stack, useRouter } from 'expo-router';

import { FormatPicker } from '@/create/FormatPicker';
import { useTheme } from '@/ui/theme';

export default function BrowseFormats() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.accentText,
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
      <FormatPicker
        onPick={(format) => router.replace({ pathname: '/editor', params: { format } })}
      />
    </>
  );
}
