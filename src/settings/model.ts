/**
 * The Settings sheet's values (DESIGN.md, "Settings (sheet)"): defaults, validation of what
 * was stored, and the scanning helpers that depend on them. Pure TypeScript; persistence is
 * in ./storage and the React side in ./SettingsProvider.
 */
import { FORMATS, formatIdForScan, type FormatEntry, zxingFormatsFor } from '@/core/formats';
import type { ScanResult } from '@/core/scan-result';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export interface Settings {
  // Scanning
  saveEveryScan: boolean;
  mergeRepeatScans: boolean;
  hapticTick: boolean;
  soundOnScan: boolean;
  openLinksStraightAway: boolean;
  startInBatchMode: boolean;
  /**
   * Registry ids of scannable formats the user turned off ("Formats to look for"). Stored
   * as the ones turned off, so formats added in later versions start switched on.
   */
  disabledScanFormats: string[];
  // Creating
  addQuietZone: boolean;
  // Appearance
  theme: ThemePreference;
  // Privacy
  lockLibrary: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  saveEveryScan: true,
  mergeRepeatScans: true,
  hapticTick: true,
  soundOnScan: false,
  openLinksStraightAway: false,
  startInBatchMode: false,
  disabledScanFormats: [],
  addQuietZone: true,
  theme: 'system',
  lockLibrary: false,
});

const BOOLEAN_KEYS = [
  'saveEveryScan',
  'mergeRepeatScans',
  'hapticTick',
  'soundOnScan',
  'openLinksStraightAway',
  'startInBatchMode',
  'addQuietZone',
  'lockLibrary',
] as const satisfies readonly (keyof Settings)[];

/** Formats the scanner can read, in the Format picker's category order. */
export const SCANNABLE_FORMATS: readonly FormatEntry[] = FORMATS.filter((f) => f.scannable);

const SCANNABLE_IDS = new Set(SCANNABLE_FORMATS.map((f) => f.id));

/**
 * Reads stored settings, keeping every valid value and falling back to the default for
 * anything missing, mistyped or unknown. Never throws.
 */
export function parseSettings(stored: string | null | undefined): Settings {
  let raw: unknown;
  try {
    raw = stored ? JSON.parse(stored) : {};
  } catch {
    raw = {};
  }
  const input = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  const value = input as Record<string, unknown>;
  const settings: Settings = { ...DEFAULT_SETTINGS, disabledScanFormats: [] };
  for (const key of BOOLEAN_KEYS) {
    if (typeof value[key] === 'boolean') settings[key] = value[key];
  }
  if (THEME_PREFERENCES.includes(value.theme as ThemePreference)) {
    settings.theme = value.theme as ThemePreference;
  }
  if (Array.isArray(value.disabledScanFormats)) {
    settings.disabledScanFormats = normalizeDisabled(
      value.disabledScanFormats.filter((v): v is string => typeof v === 'string')
    );
  }
  return settings;
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

/** Known scannable ids only, deduplicated, never all of them (something must stay on). */
function normalizeDisabled(ids: readonly string[]): string[] {
  const out = [...new Set(ids.filter((id) => SCANNABLE_IDS.has(id)))];
  return out.length >= SCANNABLE_FORMATS.length ? [] : out;
}

/** Applies a partial update, validating it like stored settings. */
export function applySettings(current: Settings, patch: Partial<Settings>): Settings {
  return parseSettings(serializeSettings({ ...current, ...patch }));
}

export function isScanFormatEnabled(settings: Settings, id: string): boolean {
  return !settings.disabledScanFormats.includes(id);
}

/**
 * Turns one format on or off. The last format left on cannot be turned off: an empty list
 * would mean "everything" to the reader.
 */
export function toggleScanFormat(settings: Settings, id: string, enabled: boolean): Settings {
  if (!SCANNABLE_IDS.has(id)) return settings;
  const disabled = new Set(settings.disabledScanFormats);
  if (enabled) disabled.delete(id);
  else disabled.add(id);
  if (disabled.size >= SCANNABLE_FORMATS.length) return settings;
  return { ...settings, disabledScanFormats: [...disabled] };
}

/** Turns every format on, or every format but the first common one off. */
export function setAllScanFormats(settings: Settings, enabled: boolean): Settings {
  if (enabled) return { ...settings, disabledScanFormats: [] };
  const keep = SCANNABLE_FORMATS.find((f) => f.common) ?? SCANNABLE_FORMATS[0];
  return {
    ...settings,
    disabledScanFormats: SCANNABLE_FORMATS.filter((f) => f.id !== keep?.id).map((f) => f.id),
  };
}

export function enabledScanFormatCount(settings: Settings): number {
  return SCANNABLE_FORMATS.length - settings.disabledScanFormats.length;
}

/** zxing format names to ask the reader for; undefined means every format. */
export function readerFormats(settings: Settings): string[] | undefined {
  if (settings.disabledScanFormats.length === 0) return undefined;
  const disabled = new Set(settings.disabledScanFormats);
  return zxingFormatsFor(SCANNABLE_FORMATS.filter((f) => !disabled.has(f.id)).map((f) => f.id));
}

/**
 * Whether a read code passes the filter. The reader is asked per zxing format, and several
 * registry formats share one (ISBN and EAN-13, say), so results are checked again here.
 */
export function acceptsResult(settings: Settings, result: ScanResult): boolean {
  if (settings.disabledScanFormats.length === 0) return true;
  return !settings.disabledScanFormats.includes(formatIdForScan(result));
}

/** The Scan top bar's filter label: "All formats", one format's name, or "N formats". */
export function formatFilterLabel(settings: Settings): string {
  const count = enabledScanFormatCount(settings);
  if (count === SCANNABLE_FORMATS.length) return 'All formats';
  if (count === 1) {
    const only = SCANNABLE_FORMATS.find((f) => isScanFormatEnabled(settings, f.id));
    if (only) return only.name;
  }
  return `${count} formats`;
}

/** The value on the "Formats to look for" row: "All", or "N of M". */
export function formatFilterSummary(settings: Settings): string {
  const count = enabledScanFormatCount(settings);
  return count === SCANNABLE_FORMATS.length ? 'All' : `${count} of ${SCANNABLE_FORMATS.length}`;
}
