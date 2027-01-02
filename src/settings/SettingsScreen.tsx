// Settings on iOS and Android (DESIGN.md, "Settings"), built from the platform's own grouped list
// (./list): a SwiftUI Form on iOS and a Material 3 Expressive list on Android, with native
// switches and pickers. Nothing here is drawn by hand.
import { Text } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { Linking, Platform } from 'react-native';

import { FORMATS } from '@/core';
import { useLibraryLock } from '@/lock/LibraryLock';
import { formatFilterSummary, type ThemePreference } from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/ui/theme';
import { useToolbarIcons } from '@/ui/toolbarIcon';

import {
  ActionRow,
  MenuRow,
  SettingsFooter,
  SettingsList,
  SettingsSection,
  SwitchRow,
  ValueRow,
} from './list';
import { PRIVACY_POLICY_URL, SOURCE_CODE_URL, useSettingsActions } from './useSettingsActions';

const THEMES: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// Face ID is Apple's name. Android unlocks with a fingerprint, a face or a PIN, all of which it
// calls the screen lock.
const LOCK_LABEL =
  Platform.OS === 'android' ? 'Lock library with screen lock' : 'Lock library with Face ID';

export function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { settings, update } = useSettings();
  const lock = useLibraryLock();
  const actions = useSettingsActions();
  const icons = useToolbarIcons({ close: 'xmark' }, colors.text);

  // An action is a plain label until the library has loaded.
  const whenReady = (run: () => Promise<void>) => (actions.ready ? () => void run() : undefined);

  return (
    <>
      {/* A sheet on iOS, with the standard close button: changes apply as they are made, so there
          is nothing to confirm with Done. A screen on Android, left with the back arrow. */}
      {Platform.OS === 'ios' && (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            icon={icons.close}
            accessibilityLabel="Close"
            onPress={() => router.back()}
          />
        </Stack.Toolbar>
      )}
      <SettingsList>
        <SettingsSection title="Scanning">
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
          <ValueRow
            label="Formats to look for"
            value={formatFilterSummary(settings)}
            onPress={() => router.push('/settings/formats')}
          />
        </SettingsSection>

        <SettingsSection title="Creating">
          <SwitchRow
            label="Add quiet zone"
            value={settings.addQuietZone}
            onValueChange={(v) => update({ addQuietZone: v })}
          />
        </SettingsSection>

        <SettingsSection title="Appearance">
          <MenuRow
            label="Theme"
            options={THEMES}
            value={settings.theme}
            onChange={(theme) => update({ theme })}
          />
        </SettingsSection>

        <SettingsSection title="Privacy">
          <SwitchRow
            label={LOCK_LABEL}
            value={settings.lockLibrary}
            disabled={lock.available !== true && !settings.lockLibrary}
            onValueChange={(v) => void lock.setEnabled(v)}
          />
          <SettingsFooter>
            <Text textStyle={{ color: colors.secondaryText, fontSize: 13 }}>
              Everything stays on this device. No account, no analytics, no network calls.
            </Text>
          </SettingsFooter>
        </SettingsSection>

        <SettingsSection title="Library">
          <ActionRow label="Export library…" onPress={whenReady(actions.exportLibrary)} />
          <ActionRow label="Import…" onPress={whenReady(actions.importLibrary)} />
          <ActionRow label="Delete all codes…" destructive onPress={whenReady(actions.deleteAll)} />
        </SettingsSection>

        <SettingsSection title="About">
          <ValueRow label="Version" value={actions.version} />
          <ValueRow
            label="Supported formats"
            value={String(FORMATS.length)}
            onPress={() => router.push('/settings/supported-formats')}
          />
          <ValueRow
            label="Open-source licences"
            onPress={() => router.push('/settings/licences')}
          />
          <ValueRow
            label="Privacy policy"
            chevron={false}
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
          />
          <ValueRow
            label="Source code"
            value="AGPL-3.0"
            chevron={false}
            onPress={() => void Linking.openURL(SOURCE_CODE_URL)}
          />
        </SettingsSection>
      </SettingsList>
    </>
  );
}
