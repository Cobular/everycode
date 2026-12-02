// Settings (DESIGN.md, "Settings (sheet)").
import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView } from 'react-native';

import { BackupError, FORMATS } from '@/core';
import { exportLibraryFile, importLibraryFile, importSummary } from '@/data/backupActions';
import { notifyLibraryChanged, useCodeStore } from '@/data/StoreProvider';
import { useLibraryLock } from '@/lock/LibraryLock';
import { formatFilterSummary, type ThemePreference } from '@/settings/model';
import { useSettings } from '@/settings/SettingsProvider';
import { confirm, notify } from '@/ui/dialogs';
import { ActionRow, GroupedSection, InfoRow, NavRow, SegmentedRow, SwitchRow } from '@/ui/grouped';
import { NATIVE_HEADER } from '@/ui/TabStack';
import { useTheme } from '@/ui/theme';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';

const SOURCE_CODE_URL = 'https://github.com/Cobular/everycode';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { settings, update } = useSettings();
  const lock = useLibraryLock();
  const store = useCodeStore();
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (e) {
      notify(
        e instanceof BackupError ? 'Not an Everycode backup' : 'Something went wrong',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setBusy(false);
    }
  };

  const exportLibrary = () =>
    run(async () => {
      if (!store) return;
      await exportLibraryFile(store);
    });

  const importLibrary = () =>
    run(async () => {
      if (!store) return;
      const r = await importLibraryFile(store);
      if (!r) return;
      notifyLibraryChanged();
      notify('Imported', importSummary(r));
    });

  const deleteAll = () =>
    run(async () => {
      if (!store) return;
      const ok = await confirm({
        title: 'Delete all codes?',
        message: 'This cannot be undone.',
        confirmLabel: 'Delete all',
        destructive: true,
      });
      if (!ok) return;
      await store.deleteAll();
      notifyLibraryChanged();
    });

  const commit = Constants.expoConfig?.extra?.commit as string | undefined;
  const version = [Constants.expoConfig?.version, commit && `(${commit})`]
    .filter(Boolean)
    .join(' ');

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
          <ActionRow label="Export library…" onPress={exportLibrary} disabled={!store || busy} />
          <ActionRow label="Import…" onPress={importLibrary} disabled={!store || busy} />
          <ActionRow
            label="Delete all codes…"
            destructive
            onPress={deleteAll}
            disabled={!store || busy}
          />
        </GroupedSection>

        <GroupedSection title="About">
          <InfoRow label="Version" value={version} />
          <NavRow
            label="Supported formats"
            value={String(FORMATS.length)}
            onPress={() => router.push('/settings/supported-formats')}
          />
          <NavRow label="Open-source licences" onPress={() => router.push('/settings/licences')} />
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
