// Settings → Scanning → Formats to look for, on web: every format the scanner can read, by
// category. iOS and Android use FormatsToLookFor.tsx.
import { ScrollView } from 'react-native';

import { formatsByCategory } from '@/core/formats';
import {
  enabledScanFormatCount,
  isScanFormatEnabled,
  SCANNABLE_FORMATS,
  setAllScanFormats,
  toggleScanFormat,
} from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';
import { GroupedSection, SwitchRow } from '@/ui/grouped';
import { useTheme } from '@/ui/theme';

const GROUPS = formatsByCategory(SCANNABLE_FORMATS);

export function FormatsToLookFor() {
  const { colors } = useTheme();
  const { settings, set } = useSettings();
  const count = enabledScanFormatCount(settings);
  const all = count === SCANNABLE_FORMATS.length;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 40 }}
      contentInsetAdjustmentBehavior="automatic"
    >
      <GroupedSection>
        <SwitchRow
          label="All formats"
          value={all}
          onValueChange={(on) => set((s) => setAllScanFormats(s, on))}
        />
      </GroupedSection>
      {GROUPS.map((group) => (
        <GroupedSection key={group.category} title={group.title}>
          {group.formats.map((f) => {
            const on = isScanFormatEnabled(settings, f.id);
            return (
              <SwitchRow
                key={f.id}
                label={f.name}
                value={on}
                // The last format left on stays on.
                disabled={on && count === 1}
                onValueChange={(v) => set((s) => toggleScanFormat(s, f.id, v))}
              />
            );
          })}
        </GroupedSection>
      ))}
    </ScrollView>
  );
}
