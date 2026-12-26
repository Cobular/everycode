// Settings → Scanning → Formats to look for: every format the scanner can read, by category,
// in the platform's own grouped list with native switches.
import { formatsByCategory } from '@/core/formats';
import {
  enabledScanFormatCount,
  isScanFormatEnabled,
  SCANNABLE_FORMATS,
  setAllScanFormats,
  toggleScanFormat,
} from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';

import { SettingsList, SettingsSection, SwitchRow } from './list';

const GROUPS = formatsByCategory(SCANNABLE_FORMATS);

export function FormatsToLookFor() {
  const { settings, set } = useSettings();
  const count = enabledScanFormatCount(settings);
  const all = count === SCANNABLE_FORMATS.length;

  return (
    <SettingsList>
      <SettingsSection>
        <SwitchRow
          label="All formats"
          value={all}
          onValueChange={(on) => set((s) => setAllScanFormats(s, on))}
        />
      </SettingsSection>
      {GROUPS.map((group) => (
        <SettingsSection key={group.category} title={group.title}>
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
        </SettingsSection>
      ))}
    </SettingsList>
  );
}
