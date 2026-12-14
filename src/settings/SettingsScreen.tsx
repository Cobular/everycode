// Settings on iOS and Android (DESIGN.md, "Settings (sheet)"), built from the platform's own
// grouped list: a SwiftUI Form on iOS and a Material 3 Expressive list on Android, with native
// switches and pickers. Nothing here is drawn by hand.
import { FieldGroup, Host, Icon, ListItem, Picker, Row, Switch, Text } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { Linking, Platform } from 'react-native';

import { FORMATS } from '@/core';
import { useLibraryLock } from '@/lock/LibraryLock';
import { formatFilterSummary, type ThemePreference } from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/ui/theme';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';

import { SOURCE_CODE_URL, useSettingsActions } from './useSettingsActions';

const THEMES: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsScreen() {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const { settings, update } = useSettings();
  const lock = useLibraryLock();
  const actions = useSettingsActions();

  const value = (text: string) => <Text textStyle={{ color: colors.secondaryText }}>{text}</Text>;
  // A row that opens something: iOS marks it with a chevron after the value; Material does not.
  const opens = (text?: string) =>
    Platform.OS === 'ios' ? (
      <Row spacing={6} alignment="center">
        {text ? value(text) : null}
        <Icon name="chevron.right" size={13} color={colors.separator} />
      </Row>
    ) : text ? (
      value(text)
    ) : undefined;
  const action = (label: string, onPress: () => void, destructive = false) => (
    <ListItem onPress={actions.ready ? onPress : undefined}>
      <Text textStyle={{ color: destructive ? colors.destructive : colors.accentText }}>
        {label}
      </Text>
    </ListItem>
  );

  return (
    <>
      <Stack.Toolbar placement="right">
        <ToolbarTextButton variant="done" tintColor={colors.accent} onPress={() => router.back()}>
          Done
        </ToolbarTextButton>
      </Stack.Toolbar>
      <Host style={{ flex: 1 }} colorScheme={scheme}>
        <FieldGroup>
          <FieldGroup.Section title="Scanning">
            <Switch
              label="Save every scan"
              value={settings.saveEveryScan}
              onValueChange={(v) => update({ saveEveryScan: v })}
            />
            <Switch
              label="Merge repeat scans"
              value={settings.mergeRepeatScans}
              onValueChange={(v) => update({ mergeRepeatScans: v })}
            />
            <Switch
              label="Haptic tick on scan"
              value={settings.hapticTick}
              onValueChange={(v) => update({ hapticTick: v })}
            />
            <Switch
              label="Sound on scan"
              value={settings.soundOnScan}
              onValueChange={(v) => update({ soundOnScan: v })}
            />
            <Switch
              label="Open links straight away"
              value={settings.openLinksStraightAway}
              onValueChange={(v) => update({ openLinksStraightAway: v })}
            />
            <Switch
              label="Start in batch mode"
              value={settings.startInBatchMode}
              onValueChange={(v) => update({ startInBatchMode: v })}
            />
            <ListItem
              onPress={() => router.push('/settings/formats')}
              trailing={opens(formatFilterSummary(settings))}
            >
              Formats to look for
            </ListItem>
          </FieldGroup.Section>

          <FieldGroup.Section title="Creating">
            <Switch
              label="Add quiet zone"
              value={settings.addQuietZone}
              onValueChange={(v) => update({ addQuietZone: v })}
            />
          </FieldGroup.Section>

          <FieldGroup.Section title="Appearance">
            <ListItem
              trailing={
                <Picker
                  accessibilityLabel="Theme"
                  selectedValue={settings.theme}
                  onValueChange={(theme) => update({ theme })}
                >
                  {THEMES.map((t) => (
                    <Picker.Item key={t.value} label={t.label} value={t.value} />
                  ))}
                </Picker>
              }
            >
              Theme
            </ListItem>
          </FieldGroup.Section>

          <FieldGroup.Section title="Privacy">
            <Switch
              label="Lock library with Face ID"
              value={settings.lockLibrary}
              disabled={lock.available !== true && !settings.lockLibrary}
              onValueChange={(v) => void lock.setEnabled(v)}
            />
            <FieldGroup.SectionFooter>
              <Text textStyle={{ color: colors.secondaryText, fontSize: 13 }}>
                Everything stays on this device. No account, no analytics, no network calls.
              </Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>

          <FieldGroup.Section title="Library">
            {action('Export library…', () => void actions.exportLibrary())}
            {action('Import…', () => void actions.importLibrary())}
            {action('Delete all codes…', () => void actions.deleteAll(), true)}
          </FieldGroup.Section>

          <FieldGroup.Section title="About">
            <ListItem trailing={value(actions.version)}>Version</ListItem>
            <ListItem
              onPress={() => router.push('/settings/supported-formats')}
              trailing={opens(String(FORMATS.length))}
            >
              Supported formats
            </ListItem>
            <ListItem onPress={() => router.push('/settings/licences')} trailing={opens()}>
              Open-source licences
            </ListItem>
            <ListItem
              onPress={() => void Linking.openURL(SOURCE_CODE_URL)}
              trailing={value('AGPL-3.0')}
            >
              Source code
            </ListItem>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
