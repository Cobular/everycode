// Settings → About → Open-source licences (iOS: LicencesScreen.ios.tsx).
import { Linking, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GroupedSection, NavRow } from '@/ui/grouped';
import { useTheme } from '@/ui/theme';
import { useSideInsets } from '@/ui/useSideInsets';

import { LICENCES } from './licences';

export function LicencesScreen() {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const sides = useSideInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      // Android draws the list behind its navigation bar; iOS adjusts the inset itself.
      contentContainerStyle={{
        ...sides,
        paddingBottom: Platform.OS === 'android' ? 24 + bottom : 40,
      }}
      contentInsetAdjustmentBehavior="automatic"
    >
      <GroupedSection title="Everycode · AGPL-3.0-or-later">
        {LICENCES.map((l) => (
          <NavRow
            key={l.name}
            label={l.name}
            value={l.licence}
            onPress={() => void Linking.openURL(l.url)}
          />
        ))}
      </GroupedSection>
    </ScrollView>
  );
}
