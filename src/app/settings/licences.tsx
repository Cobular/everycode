// Settings → About → Open-source licences.
import { Linking, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LICENCES } from '@/settings/licences';
import { GroupedSection, NavRow } from '@/ui/grouped';
import { useTheme } from '@/ui/theme';

export default function Licences() {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      // Android draws the list behind its navigation bar; iOS adjusts the inset itself.
      contentContainerStyle={{ paddingBottom: Platform.OS === 'android' ? 24 + bottom : 40 }}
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
