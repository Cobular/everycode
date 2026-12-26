// Settings → About → Open-source licences, in SwiftUI's own grouped list. A row opens the
// project's page in the browser, so it has no chevron.
import { Linking } from 'react-native';

import { LICENCES } from './licences';
import { SettingsList, SettingsSection, ValueRow } from './list';

export function LicencesScreen() {
  return (
    <SettingsList>
      <SettingsSection title="Everycode · AGPL-3.0-or-later">
        {LICENCES.map((l) => (
          <ValueRow
            key={l.name}
            label={l.name}
            value={l.licence}
            chevron={false}
            onPress={() => void Linking.openURL(l.url)}
          />
        ))}
      </SettingsSection>
    </SettingsList>
  );
}
