// Settings → About → Open-source licences.
import { Linking, ScrollView } from 'react-native';

import { LICENCES } from '@/settings/licences';
import { GroupedSection, NavRow } from '@/ui/grouped';
import { useTheme } from '@/ui/theme';

export default function Licences() {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 40 }}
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
