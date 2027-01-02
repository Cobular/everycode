// Settings on web (DESIGN.md, "Settings"): the iOS look, drawn here. iOS and Android use
// SettingsScreen.tsx, which is built from the platform's own list and controls.
import { Stack, useRouter } from 'expo-router';
import { Linking, ScrollView } from 'react-native';

import { FORMATS } from '@/core';
import { useLibraryLock } from '@/lock/LibraryLock';
import { formatFilterSummary, type ThemePreference } from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';
import { ActionRow, GroupedSection, InfoRow, NavRow, SegmentedRow, SwitchRow } from '@/ui/grouped';
import { NATIVE_HEADER } from '@/ui/TabStack';
import { useTheme } from '@/ui/theme';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';

import { PRIVACY_POLICY_URL, SOURCE_CODE_URL, useSettingsActions } from './useSettingsActions';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

export function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { settings, update } = useSettings();
  const lock = useLibraryLock();
  const { ready, exportLibrary, importLibrary, deleteAll, version } = useSettingsActions();

  return (
    <>
      {NATIVE_HEADER && (
        <Stack.Toolbar placement="right">
          <ToolbarTextButton variant="done" tintColor={colors.accent} onPress={() => router.back()}>
            Done
          </ToolbarTextButton>
        </Stack.Toolbar>
      )}
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: 40 }}
        contentInsetAdjustmentBehavior="automatic"
      >
        <GroupedSection title="Scanning">
          <SwitchRow
            label="Save every scan"
            value={settings.saveEveryScan}
            onValueChange={(v) => update({ saveEveryScan: v })}
          />
          <SwitchRow
            label="Merge repeat scans"
            value={settings.mergeRepeatScans}
            onValueChange={(v) => update({ mergeRepeatScans: v })}
          />
          <SwitchRow
            label="Haptic tick on scan"
            value={settings.hapticTick}
            onValueChange={(v) => update({ hapticTick: v })}
          />
          <SwitchRow
            label="Sound on scan"
            value={settings.soundOnScan}
            onValueChange={(v) => update({ soundOnScan: v })}
          />
          <SwitchRow
            label="Open links straight away"
            value={settings.openLinksStraightAway}
            onValueChange={(v) => update({ openLinksStraightAway: v })}
          />
          <SwitchRow
            label="Start in batch mode"
            value={settings.startInBatchMode}
            onValueChange={(v) => update({ startInBatchMode: v })}
          />
          <NavRow
            label="Formats to look for"
            value={formatFilterSummary(settings)}
            onPress={() => router.push('/settings/formats')}
          />
        </GroupedSection>

        <GroupedSection title="Creating">
          <SwitchRow
            label="Add quiet zone"
            value={settings.addQuietZone}
            onValueChange={(v) => update({ addQuietZone: v })}
          />
        </GroupedSection>

        <GroupedSection title="Appearance">
          <SegmentedRow
            label="Theme"
            options={THEME_OPTIONS}
            value={settings.theme}
            onChange={(theme) => update({ theme })}
          />
        </GroupedSection>

        <GroupedSection
          title="Privacy"
          footer="Everything stays on this device. No account, no analytics, no network calls."
        >
          <SwitchRow
            label="Lock library with Face ID"
            value={settings.lockLibrary}
            disabled={lock.available !== true && !settings.lockLibrary}
            onValueChange={(v) => void lock.setEnabled(v)}
          />
        </GroupedSection>

        <GroupedSection title="Library">
          <ActionRow label="Export library…" onPress={exportLibrary} disabled={!ready} />
          <ActionRow label="Import…" onPress={importLibrary} disabled={!ready} />
          <ActionRow label="Delete all codes…" destructive onPress={deleteAll} disabled={!ready} />
        </GroupedSection>

        <GroupedSection title="About">
          <InfoRow label="Version" value={version} />
          <NavRow
            label="Supported formats"
            value={String(FORMATS.length)}
            onPress={() => router.push('/settings/supported-formats')}
          />
          <NavRow label="Open-source licences" onPress={() => router.push('/settings/licences')} />
          <NavRow label="Privacy policy" onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)} />
          <NavRow
            label="Source code"
            value="AGPL-3.0"
            onPress={() => void Linking.openURL(SOURCE_CODE_URL)}
          />
        </GroupedSection>
      </ScrollView>
    </>
  );
}
