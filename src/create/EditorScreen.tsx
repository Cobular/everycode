// The Editor (DESIGN.md, "Editor"): Cancel, the title and Save; the live preview; the data type's
// fields; Name; Symbol (format, error correction, size, colours, quiet zone); the payload; Share,
// Print and Export. All state lives in src/core/editor.
import {
  Stack,
  useLocalSearchParams,
  useNavigation,
  usePreventRemove,
  useRouter,
} from 'expo-router';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Code,
  CODE_COLOR_PRESETS,
  colorProblem,
  dataTypeInfo,
  duplicateEditor,
  editorFromCode,
  editorRoute,
  editorTitle,
  editorZoneLabels,
  encodedBytes,
  errorCorrectionChoices,
  FIELD_SPECS,
  type EditorState,
  type FieldSpec,
  formatName,
  formatToRemember,
  getFormat,
  importedEditor,
  namePlaceholder,
  payloadBytes,
  newEditor,
  newEditorForFormat,
  previewPills,
  renderInput,
  type SaveAction,
  type SaveRequest,
  saveActions,
  saveRequest,
  setColors,
  setErrorCorrection,
  setField,
  setName,
  setPayload,
  setQuietZone,
  setSize,
  sizeChoices,
  maskEventTime,
  type RenderResult,
  toggleSign,
} from '@/core';
import { notifyLibraryChanged, useCodeStore, useStoreState } from '@/data/StoreProvider';
import type { CodeStore } from '@/data/store';
import {
  CodeImage,
  exportCode,
  type ExportKind,
  type ExportSource,
  printCode,
  renderForDisplay,
  shareCode,
} from '@/render';
import { useSettings } from '@/settings/SettingsProvider';
import { Button } from '@/ui/Button';
import { notify } from '@/ui/dialogs';
import { fieldToDate } from '@/core/date-fields';
import { Icon } from '@/ui/Icon';
import { KeyboardScrollView } from '@/ui/KeyboardScrollView';
import { GroupedSection, MenuRow, SegmentedControl, SegmentedRow, SwitchRow } from '@/ui/grouped';
import { deliver } from '@/share/arrivals';
import { NoticeView, useNotice } from '@/ui/Notice';
import { SectionTitle } from '@/ui/SectionTitle';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import {
  font,
  lightColors,
  radii,
  rowPressFeedback,
  spacing,
  typography,
  useTheme,
} from '@/ui/theme';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';
import { handOffSavedCode } from '@/wide/savedCode';
import { useIsSplit } from '@/wide/useIsSplit';
import { useIsWide } from '@/wide/useIsWide';

import { useToolbarIcons } from '@/ui/toolbarIcon';
import { Txt } from '@/ui/Txt';
import { useSideInsets } from '@/ui/useSideInsets';

import { confirmDiscard } from './confirmDiscard';
import { BarButton, EyeIcon } from './controls';
import { CAN_LOCATE } from './currentLocation';
import { CurrentLocationRow } from './CurrentLocationRow';
import { DateField, HAS_DATE_PICKER } from './DateField';
import { useEditorSession } from './EditorSession';
import { takePendingImport } from './pendingImport';
import { EventTimePicker } from './EventTimePicker';
import { fieldKeyboard, isOnlyField, payloadKeyboard, typedFields } from './fieldEntry';
import { openFormatMemory } from './formatMemory';
import { PickerRow } from './PickerRow';
import { type PaneSize, PreviewPane } from './PreviewPane';
import { TextFieldRow } from './TextFieldRow';
import { ACCESSIBILITY_TEXT } from './textSize';
import { TypeIcon } from './TypeIcon';
import { hasUnsavedChanges } from './unsaved';
import { useContactPicker } from './useContactPicker';
import { useEventRows } from './useEventRows';
import { type FieldFocus, useFieldFocus } from './useFieldFocus';
import { useKeepPlace } from './useKeepPlace';
import { useSettled } from './useSettled';

/** The form's column, centred in a wider window. */
const MAX_WIDTH = 680;
/** The widest the code gets beside the form: a square one, then a wide one. */
const MAX_CODE = 420;
const MAX_LINEAR_CODE = 520;
const MATERIAL = Platform.OS === 'android';

/** What a screen reader calls each colour pair. */
const COLOR_NAMES: Record<string, string> = {
  black: 'Black',
  navy: 'Navy',
  accent: 'Blue',
  green: 'Green',
  maroon: 'Maroon',
  cream: 'Black on cream',
};

const FIELDS_HEADER: Partial<Record<EditorState['type'], string>> = {
  wifi: 'Network',
  bytes: 'Bytes',
};

const ONLY_PLACEHOLDER = 'Text to encode';
const EXPORT_KINDS = ['png', 'svg', 'pdf'] as const;

/** Loads what the route opens into the session, once. */
function useLoadEditor(): 'loading' | 'ready' | 'missing' {
  const params = useLocalSearchParams();
  const { state, setState } = useEditorSession();
  const storeState = useStoreState();
  const { settings } = useSettings();
  const [notFound, setNotFound] = useState(false);
  const route = useMemo(() => editorRoute(params), [params]);
  const needsStore = route.kind === 'edit' || route.kind === 'duplicate';
  const missing =
    notFound || route.kind === 'invalid' || (needsStore && storeState.status === 'failed');

  useEffect(() => {
    if (state || missing) return;
    const quietZone = settings.addQuietZone;
    if (route.kind === 'format') {
      setState(newEditorForFormat(route.format, { quietZone }));
      return;
    }
    if (storeState.status === 'opening' || storeState.status === 'waiting') return;
    const store = storeState.store;
    let cancelled = false;
    if (route.kind === 'type') {
      const lastFormats = store
        ? openFormatMemory(store)
            .then((m) => m.load())
            .catch(() => ({}))
        : Promise.resolve({});
      void lastFormats.then((last) => {
        if (cancelled) return;
        const options = { lastFormats: last, quietZone };
        const target = takePendingImport(route.importId);
        setState(target ? importedEditor(target, options) : newEditor(route.type, options));
      });
    } else if (store) {
      void store.getCode(route.id).then(
        (code) => {
          if (cancelled) return;
          if (!code) setNotFound(true);
          else
            setState(
              route.kind === 'duplicate'
                ? duplicateEditor(code, { quietZone })
                : editorFromCode(code, { quietZone })
            );
        },
        () => !cancelled && setNotFound(true)
      );
    }
    return () => {
      cancelled = true;
    };
  }, [state, missing, route, storeState, settings.addQuietZone, setState]);

  return state ? 'ready' : missing ? 'missing' : 'loading';
}

export function EditorScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useLoadEditor();
  const { state } = useEditorSession();
  const headerOptions = useNativeHeaderOptions();
  const icons = useToolbarIcons({ close: 'xmark' }, colors.text);
  // iOS and Android use the native header; web draws its own bar. On iOS the modal is a sheet
  // below the status bar; elsewhere it fills the screen.
  const top = NATIVE_HEADER ? 0 : insets.top + 8;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/create'));

  if (status !== 'ready' || !state) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: top }]}>
        {NATIVE_HEADER ? (
          <>
            <Stack.Screen options={{ ...headerOptions, headerShown: true, title: '' }} />
            <Stack.Toolbar placement="left">
              <Stack.Toolbar.Button
                icon={icons.close}
                accessibilityLabel="Cancel"
                onPress={close}
              />
            </Stack.Toolbar>
          </>
        ) : (
          <View style={styles.topBar}>
            <BarButton label="Cancel" onPress={close} />
          </View>
        )}
        {status === 'missing' ? (
          <Text style={[typography.body, styles.missing, { color: colors.secondaryText }]}>
            Not found
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    // The form's own safe area, which on iOS counts the header over it.
    <SafeAreaProvider>
      <EditorForm state={state} top={top} onClose={close} />
    </SafeAreaProvider>
  );
}

// Outside the component: React Compiler skips a component with a condition inside a `try`, and
// then every keystroke renders the native header and all the rows and buttons again.
async function writeCode(
  store: CodeStore,
  req: Extract<SaveRequest, { ok: true }>,
  state: EditorState
): Promise<Code> {
  const code =
    req.kind === 'save'
      ? await store.saveCreated(req.id ? { ...req.input, id: req.id } : req.input)
      : await store.saveAsCopy(req.sourceId, req.input);
  const remember = formatToRemember(state);
  if (remember) {
    await openFormatMemory(store)
      .then((m) => m.remember(remember.type, remember.format))
      .catch(() => {});
  }
  notifyLibraryChanged();
  return code;
}

/** Characters. A QR code of 250 takes the Android emulator 0.6 s to draw, and one of 1,000, 4 s. */
const SLOW_TO_DRAW = 250;

function EditorForm({ state, top, onClose }: { state: EditorState; top: number; onClose(): void }) {
  const router = useRouter();
  const navigation = useNavigation();
  const store = useCodeStore();
  const { setState } = useEditorSession();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const headerOptions = useNativeHeaderOptions();
  const icons = useToolbarIcons({ close: 'xmark' }, colors.text);
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  // The code beside the form, where there is room for both.
  const split = useIsSplit() || wide;
  const sides = useSideInsets(MAX_WIDTH);
  const header = NATIVE_HEADER ? insets.top : 0;
  const { scrollProps, onCodeLayout } = useKeepPlace(!split, header);
  const [busy, setBusy] = useState(false);
  const [opened] = useState(state);
  // Set when it is settled that the Editor closes: saved, or its changes discarded.
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const { notice, show } = useNotice(3000);
  const onNotice = (message: string) => {
    show(message);
    // Android reads the notice out as it appears.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  };

  // Cancel, a swipe down and Android's Back all come through here.
  usePreventRemove(!leave && hasUnsavedChanges(opened, state), ({ data }) => {
    Keyboard.dismiss();
    void confirmDiscard().then((discard) => {
      if (discard) setLeave(() => () => navigation.dispatch(data.action));
    });
  });
  useEffect(() => leave?.(), [leave]);

  const update = (fn: (s: EditorState) => EditorState) => setState((s) => (s ? fn(s) : s));

  // One that opens with a lot in it shows its fields first, and the code when it is drawn.
  const drawn = useSettled(
    state,
    state.payload.length > SLOW_TO_DRAW ? { ...state, payload: '' } : state
  );
  const input = useMemo(() => renderInput(drawn), [drawn]);
  const rendered = useMemo(() => renderForDisplay(input), [input]);
  const empty = state.payload.trim() === '';
  const problem = empty || drawn.payload.trim() === '' ? null : fieldProblem(drawn, rendered);
  const actions = saveActions(state);
  const primary: SaveAction = actions[0];
  // What has been typed, not what was last drawn. The buttons read it when they are pressed, so
  // typing doesn't render the native header and every button again.
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);

  const save = async (action: SaveAction) => {
    if (busy || !store) return;
    const state = latest.current;
    const req = saveRequest(state, action);
    if (!req.ok) {
      notify(
        state.payload.trim() === '' ? 'Nothing to save yet' : 'Can’t save this code',
        state.payload.trim() === '' ? undefined : req.message
      );
      return;
    }
    setBusy(true);
    try {
      const code = await writeCode(store, req, state);
      setLeave(() => () => {
        // Shared into the app over another Editor, whose changes are still to be saved.
        if ((navigation.getState()?.index ?? 0) > 0) {
          if (wide) handOffSavedCode(code);
          router.back();
          deliver(Promise.resolve({ notice: 'Saved' }));
        } else if (wide) {
          // The wide layout has no full-screen Detail: back in the shell, the code opens in the
          // detail pane, selected in the list.
          handOffSavedCode(code);
          if (router.canGoBack()) router.back();
          else router.replace('/library');
        } else {
          router.dismissTo({ pathname: '/code/[id]', params: { id: code.id } });
        }
      });
    } catch (e) {
      notify('Can’t save this code', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const run = (task: (source: ExportSource) => Promise<unknown>) => {
    const { current } = latest;
    const source = {
      ...renderInput(current),
      name: current.name.trim() || namePlaceholder(current),
    };
    if (!renderForDisplay(source).ok) return;
    task(source).catch((e: unknown) =>
      notify('Something went wrong', e instanceof Error ? e.message : String(e))
    );
  };
  const exportAs = (kind: ExportKind) =>
    run((source) => (Platform.OS === 'web' ? exportCode(source, kind) : shareCode(source, kind)));
  // Web draws its buttons, and their fill is too close to the page's.
  const stacked = fontScale >= ACCESSIBILITY_TEXT;
  const action = [
    !stacked && styles.action,
    Platform.OS === 'web' && { backgroundColor: colors.card },
  ];
  const saveLabel = primary === 'save' ? 'Save' : 'Save as copy';
  const saveDisabled = busy || !store || !rendered.ok;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: top }]}>
      {NATIVE_HEADER ? (
        <>
          <Stack.Screen
            options={{ ...headerOptions, headerShown: true, title: editorTitle(state) }}
          />
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              icon={icons.close}
              accessibilityLabel="Cancel"
              onPress={onClose}
            />
          </Stack.Toolbar>
          <Stack.Toolbar placement="right">
            <ToolbarTextButton
              variant="done"
              tintColor={colors.accent}
              disabled={saveDisabled}
              onPress={() => void save(primary)}
            >
              {saveLabel}
            </ToolbarTextButton>
          </Stack.Toolbar>
        </>
      ) : (
        <View style={styles.topBar}>
          <BarButton label="Cancel" onPress={onClose} />
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[styles.navTitle, { color: colors.text }]}
          >
            {editorTitle(state)}
          </Text>
          <BarButton
            label={saveLabel}
            filled
            disabled={saveDisabled}
            onPress={() => void save(primary)}
          />
        </View>
      )}
      <View style={styles.halves}>
        {split ? (
          <PreviewPane insets={{ ...insets, top: header, right: 0 }}>
            {(room) => <Preview state={drawn} rendered={rendered} room={room} />}
          </PreviewPane>
        ) : null}
        <View style={styles.half}>
          <KeyboardScrollView
            {...scrollProps}
            // Stay where the person scrolled to, instead of going back to where typing began.
            disableScrollOnKeyboardHide
            contentInsetAdjustmentBehavior={NATIVE_HEADER ? 'automatic' : 'never'}
            contentContainerStyle={[
              styles.form,
              sides,
              split && styles.rightHalf,
              { paddingBottom: insets.bottom + 40 },
            ]}
            keyboardDismissMode="interactive"
          >
            {split ? null : (
              <View onLayout={onCodeLayout}>
                <Preview state={drawn} rendered={rendered} />
              </View>
            )}
            {state.mode === 'edit-scanned' ? (
              <Text
                style={[styles.note, { backgroundColor: colors.accentTint, color: colors.text }]}
              >
                The original stays as scanned.
              </Text>
            ) : null}

            <TypeFields state={state} problem={problem} update={update} onNotice={onNotice} />

            <GroupedSection title="Name">
              <TextFieldRow
                label="Code name"
                hideLabel
                value={state.name}
                onChangeText={(v) => update((s) => setName(s, v))}
                placeholder={namePlaceholder(state)}
                returnKeyType="done"
              />
            </GroupedSection>

            <SymbolOptions
              format={state.format}
              options={state.options}
              rendered={rendered}
              update={update}
            />

            <GroupedSection title="Payload" footer={byteCount(state)}>
              <TextFieldRow
                label="Payload"
                hideLabel
                mono
                multiline
                placeholder="Text to encode"
                {...payloadKeyboard(state.format)}
                autoCapitalize={payloadKeyboard(state.format).autoCapitalize ?? 'none'}
                autoCorrect={false}
                spellCheck={false}
                value={state.payload}
                onChangeText={(v) => update((s) => setPayload(s, v))}
              />
            </GroupedSection>

            <View style={[styles.actions, stacked && styles.stacked]}>
              <Button
                label="Share"
                fill
                style={action}
                disabled={!rendered.ok}
                onPress={() => run((source) => shareCode(source, 'png'))}
              />
              <Button
                label="Print"
                fill
                style={action}
                disabled={!rendered.ok}
                onPress={() => run(printCode)}
              />
            </View>
            {actions.includes('save-as-copy') && primary !== 'save-as-copy' ? (
              <View style={[styles.actions, stacked && styles.stacked]}>
                <Button
                  label="Save as copy"
                  fill
                  style={action}
                  disabled={saveDisabled}
                  onPress={() => void save('save-as-copy')}
                />
              </View>
            ) : null}
            <SectionTitle title="Export" style={styles.exportTitle} />
            <View style={[styles.exports, stacked && styles.stacked]}>
              {EXPORT_KINDS.map((kind) => (
                <Button
                  key={kind}
                  label={kind.toUpperCase()}
                  fill
                  style={action}
                  disabled={!rendered.ok}
                  onPress={() => exportAs(kind)}
                />
              ))}
            </View>
          </KeyboardScrollView>
        </View>
      </View>
      <NoticeView notice={notice} bottom={insets.bottom + 24} />
    </View>
  );
}

function Preview({
  state,
  rendered,
  room,
}: {
  state: EditorState;
  rendered: RenderResult;
  /** Beside the form: the half it has to itself. */
  room?: PaneSize;
}) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const input = useMemo(() => renderInput(state), [state]);
  const shape = getFormat(state.format)?.shape ?? 'matrix';
  const box = room
    ? roomyBox(shape === 'matrix', room)
    : shape === 'matrix'
      ? { width: 196, height: 196 }
      : { width: Math.min(300, screen - 2 * spacing.screenMargin - 32), height: 150 };
  return (
    <View style={[styles.preview, room && styles.roomy, { backgroundColor: colors.card }]}>
      <CodeImage
        {...input}
        width={box.width}
        height={box.height}
        style={styles.previewTile}
        // Nothing to draw yet: the type's icon holds the code's place.
        fallback={<TypeIcon type={state.type} size={64} color={lightColors.separator} />}
        accessibilityLabel={`${formatName(state.format)} preview`}
      />
      <Txt variant="footnote" color={colors.secondaryText} style={styles.caption}>
        {previewPills(state, rendered).join(' · ')}
      </Txt>
    </View>
  );
}

/** As large as the half allows, with room for the line under it. */
function roomyBox(square: boolean, { width, height }: PaneSize): PaneSize {
  const across = width - 2 * spacing.screenMargin - 2 * 20;
  if (!square) {
    const w = Math.min(MAX_LINEAR_CODE, across);
    return { width: w, height: w / 2 };
  }
  const side = Math.max(196, Math.min(MAX_CODE, across, height - 120));
  return { width: side, height: side };
}

function SymbolOptions({
  format,
  options,
  rendered,
  update,
}: {
  format: string;
  options: EditorState['options'];
  rendered: RenderResult;
  update(fn: (s: EditorState) => EditorState): void;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const press = rowPressFeedback(colors);
  const ec = errorCorrectionChoices(format);
  const sizes = sizeChoices(format);
  const ecNow = ec.find((l) => l.value === options.eclevel);
  const sizeLabel =
    options.version === null
      ? rendered.ok && rendered.sizeLabel
        ? `Auto · ${rendered.sizeLabel}`
        : 'Auto'
      : (sizes.find((s) => s.value === options.version)?.label ?? options.version);
  const problem = colorProblem(options);

  return (
    <>
      <GroupedSection title="Symbol">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Format, ${formatName(format)}`}
          onPress={() => {
            Keyboard.dismiss();
            router.push('/editor/formats');
          }}
          {...press.ripple}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: press.pressedFill }]}
        >
          <Txt>Format</Txt>
          <Txt color={colors.secondaryText} style={styles.value}>
            {formatName(format)}
          </Txt>
          {MATERIAL ? null : (
            <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
          )}
        </Pressable>

        {ec.length === 0 ? null : ec.length <= 5 ? (
          <View style={styles.stackRow}>
            <View style={styles.labelLine}>
              <Txt>Error correction</Txt>
              {ecNow?.recovery ? (
                <Txt variant="footnote" color={colors.secondaryText}>
                  Recovers {ecNow.recovery}
                </Txt>
              ) : null}
            </View>
            <SegmentedControl
              options={ec}
              value={options.eclevel}
              onChange={(v) => update((s) => setErrorCorrection(s, v))}
              accessibilityLabel="Error correction"
            />
          </View>
        ) : (
          <MenuRow
            label="Error correction"
            detail={ecNow?.recovery ? `Recovers ${ecNow.recovery}` : undefined}
            options={ec}
            value={options.eclevel}
            onChange={(v) => update((s) => setErrorCorrection(s, v))}
          />
        )}

        {sizes.length > 1 ? (
          <MenuRow
            label="Size"
            options={sizes.map((z) => ({ value: z.value ?? 'auto', label: z.label }))}
            value={options.version ?? 'auto'}
            valueLabel={sizeLabel}
            onChange={(v) => update((s) => setSize(s, v === 'auto' ? null : v))}
          />
        ) : null}

        <View style={[styles.row, styles.wrap]}>
          <Txt style={styles.grow}>Colors</Txt>
          <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Colors">
            {CODE_COLOR_PRESETS.map((p) => {
              const on = p.bar === options.barcolor && p.background === options.backgroundcolor;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityLabel={COLOR_NAMES[p.id] ?? p.id}
                  accessibilityState={{ checked: on }}
                  onPress={() => update((s) => setColors(s, p.bar, p.background))}
                  android_ripple={{ ...press.ripple.android_ripple, borderless: true, radius: 20 }}
                  style={styles.swatchTarget}
                >
                  <View
                    style={[
                      styles.swatchRing,
                      { borderColor: on ? colors.accentText : 'transparent' },
                    ]}
                  >
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: `#${p.background}`, borderColor: colors.separator },
                      ]}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: `#${p.bar}` }]} />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <SwitchRow
          label="Quiet zone"
          value={options.quietZone}
          onValueChange={(v) => update((s) => setQuietZone(s, v))}
        />
      </GroupedSection>
      {problem ? <FieldNote text={problem} error /> : null}
    </>
  );
}

/** A line under a section: what is wrong with it, or what it still needs. */
function FieldNote({ text, error }: { text: string; error: boolean }) {
  const { colors } = useTheme();
  return (
    <Txt
      variant="footnote"
      accessibilityLiveRegion="polite"
      color={error ? colors.destructive : colors.secondaryText}
      style={styles.fieldNote}
    >
      {text}
    </Txt>
  );
}

const byteCount = (state: EditorState) => {
  const n = encodedBytes(state).length;
  return `${n} ${n === 1 ? 'byte' : 'bytes'}${state.fieldsInSync ? '' : ' · fields can’t follow'}`;
};

interface FieldProblem {
  message: string;
  /** Wrong only for being too short so far. */
  unfinished: boolean;
}

function fieldProblem(state: EditorState, rendered: RenderResult): FieldProblem | null {
  if (rendered.ok) return null;
  // Half a byte cannot be drawn at all, which the renderer takes for nothing typed.
  if (state.type === 'bytes' && !payloadBytes(state)) {
    return {
      message: 'Use pairs of hex digits',
      unfinished: /^[\da-f\s]*$/i.test(state.payload),
    };
  }
  return { message: rendered.message, unfinished: rendered.problem === 'length' };
}

/** The data type's own fields: what the code will say. */
function TypeFields({
  state,
  problem,
  update,
  onNotice,
}: {
  state: EditorState;
  problem: FieldProblem | null;
  update(fn: (s: EditorState) => EditorState): void;
  onNotice(message: string): void;
}) {
  const { type } = state;
  const specs = FIELD_SPECS[type];
  const order = useMemo(() => typedFields(type, Platform.OS !== 'web'), [type]);
  const focus = useFieldFocus(order);
  const [editing, setEditing] = useState(false);
  const only = isOnlyField(type);
  const { fields } = state;
  const zones = editorZoneLabels(state);
  const eventRows = useEventRows({ type, update, onNotice });
  const text = (key: string) => {
    const value = fields[key];
    return typeof value === 'string' ? value : '';
  };
  const change = useCallback(
    (key: string, value: string | boolean) => update((s) => setField(s, key, value)),
    [update]
  );

  const contacts = useContactPicker(type, update, onNotice);

  // Too short is only wrong once typing stops; a wrong character or check digit is wrong now.
  return (
    <>
      <View style={!state.fieldsInSync && styles.outOfSync}>
        <GroupedSection title={FIELDS_HEADER[type] ?? dataTypeInfo(type).title}>
          {type === 'location' && CAN_LOCATE ? (
            <CurrentLocationRow update={update} onNotice={onNotice} />
          ) : null}
          {contacts.picker ? (
            <PickerRow
              icon="person"
              label="Choose a contact"
              offLabel="Contacts access is off"
              {...contacts.picker}
            />
          ) : null}
          {contacts.file ? (
            <PickerRow icon="person" label="Choose a contact file" {...contacts.file} />
          ) : null}
          {eventRows}
          {specs.map((spec) => (
            <Field
              key={spec.key}
              spec={spec}
              type={type}
              format={state.format}
              value={fields[spec.key] === true ? true : text(spec.key)}
              start={spec.kind === 'datetime' ? text('start') : ''}
              allDay={fields.allDay === true}
              zone={spec.key === 'start' ? zones.start : spec.key === 'end' ? zones.end : undefined}
              only={only}
              focus={focus}
              // Not one that opens filled in: the keyboard would cover what came.
              autoFocus={state.mode === 'new' && state.payload === '' && spec.key === order[0]}
              onEditing={setEditing}
              onChange={change}
            />
          ))}
        </GroupedSection>
      </View>
      {problem ? (
        <FieldNote text={problem.message} error={!(editing && problem.unfinished)} />
      ) : null}
    </>
  );
}

/** One field, with only the values it shows: typing in one doesn't render the others. */
const Field = memo(function Field({
  spec,
  type,
  format,
  value,
  start,
  allDay,
  zone,
  only,
  focus,
  autoFocus,
  onEditing,
  onChange: change,
}: {
  spec: FieldSpec;
  type: EditorState['type'];
  format: string;
  value: string | boolean;
  /** For an event's times. */
  start: string;
  allDay: boolean;
  /** An event time's zone, when it is not the device's: "London time". */
  zone?: string;
  /** The type's only field, which the section header names. */
  only: boolean;
  focus: FieldFocus;
  autoFocus: boolean;
  onEditing(editing: boolean): void;
  onChange(key: string, value: string | boolean): void;
}) {
  const { colors } = useTheme();
  const press = rowPressFeedback(colors);
  const [revealed, setRevealed] = useState(false);
  const onChange = (v: string | boolean) => change(spec.key, v);
  const text = typeof value === 'string' ? value : '';

  if (spec.kind === 'toggle') {
    return <SwitchRow label={spec.label} value={value === true} onValueChange={onChange} />;
  }
  if (spec.kind === 'choice') {
    return (
      <SegmentedRow
        label={spec.label}
        options={spec.options ?? []}
        value={text}
        onChange={onChange}
      />
    );
  }

  // Native date pickers on iOS and Android; the web types digits into a masked field below.
  if (spec.kind === 'datetime' && Platform.OS !== 'web') {
    return (
      <EventTimePicker
        label={spec.label}
        field={spec.key === 'end' ? 'end' : 'start'}
        value={text}
        start={start}
        allDay={allDay}
        zone={zone}
        onChange={onChange}
      />
    );
  }
  // A GS1 date gets the system's picker too. Text that is not a date it can read (from an
  // unusual code) stays in a text field, where it can be seen and fixed.
  if (
    HAS_DATE_PICKER &&
    spec.kind === 'yymmdd' &&
    (text.trim() === '' || fieldToDate(spec.kind, text) !== null)
  ) {
    return (
      <DateField
        label={spec.label}
        kind={spec.kind}
        value={text}
        withTime={false}
        onChange={onChange}
      />
    );
  }

  const multiline = spec.kind === 'multiline' || spec.kind === 'hex';
  const typed = fieldKeyboard(type, spec, format);
  return (
    <>
      <TextFieldRow
        ref={focus.register(spec.key)}
        label={spec.label}
        hideLabel={only}
        labelWidth={type === 'gs1' ? 140 : undefined}
        mono={spec.kind === 'hex'}
        {...typed}
        {...(spec.kind === 'datetime' && {
          placeholder: allDay ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:MM',
        })}
        {...(only && !typed.placeholder && { placeholder: ONLY_PLACEHOLDER })}
        {...(multiline ? { multiline } : focus.returnProps(spec.key))}
        autoFocus={autoFocus}
        secureTextEntry={spec.kind === 'secret' && !revealed}
        value={text}
        onChangeText={
          spec.kind === 'datetime' ? (v) => onChange(maskEventTime(v, allDay)) : onChange
        }
        onFocus={() => onEditing(true)}
        onBlur={() => onEditing(false)}
        trailing={
          spec.kind === 'number' && SIGN_KEY ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Make ${spec.label.toLowerCase()} positive or negative`}
              onPress={() => onChange(toggleSign(text))}
              style={({ pressed }) => [styles.trailing, pressed && styles.pressed]}
            >
              <Txt color={colors.accentText}>±</Txt>
            </Pressable>
          ) : spec.kind === 'secret' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
              onPress={() => setRevealed((r) => !r)}
              android_ripple={{ ...press.ripple.android_ripple, borderless: true, radius: 20 }}
              style={({ pressed }) => [styles.trailing, pressed && !MATERIAL && styles.pressed]}
            >
              <EyeIcon open={revealed} color={colors.secondaryText} size={MATERIAL ? 24 : 20} />
            </Pressable>
          ) : null
        }
      />
      {/* Only the web types its dates. */}
      {zone ? (
        <Txt variant="footnote" color={colors.secondaryText} style={styles.typedZone}>
          {zone}
        </Txt>
      ) : null}
    </>
  );
});

/** iOS and web number pads have no minus key. */
const SIGN_KEY = !MATERIAL;

/** The smallest touch target: Apple's 44, Material's 48. */
const TOUCH = MATERIAL ? 48 : 44;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
    gap: 8,
  },
  // Wide windows: fields no longer than what goes in them.
  form: { width: '100%', alignSelf: 'center' },
  navTitle: { ...font('headline'), flex: 1, textAlign: 'center' },
  caption: { textAlign: 'center' },
  missing: { textAlign: 'center', marginTop: 80 },
  preview: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 12,
    borderRadius: radii.heroCard,
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 16,
    alignItems: 'center',
    gap: 12,
  },
  roomy: { marginTop: 0, paddingVertical: 20 },
  halves: { flex: 1, flexDirection: 'row' },
  // The left safe area is the code's.
  rightHalf: { paddingLeft: 0 },
  half: { flex: 1, minWidth: 0 },
  previewTile: { borderRadius: 12, overflow: 'hidden' },
  note: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    overflow: 'hidden',
    ...font('footnote'),
  },
  outOfSync: { opacity: 0.5 },
  fieldNote: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 7 },
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wrap: { flexWrap: 'wrap' },
  grow: { flexGrow: 1 },
  value: { flex: 1, textAlign: 'right' },
  // 44 to touch (48 on Android), more for a ± in large text; the drawing ends where the row's
  // other values do.
  trailing: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  // Under the value, past the row's 96 label and 12 gap.
  typedZone: { marginTop: -8, paddingBottom: 10, paddingLeft: spacing.rowPadding + 108 },
  stackRow: { paddingHorizontal: spacing.rowPadding, paddingVertical: 12, gap: 8 },
  labelLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  // The last ring ends where the row's other values do.
  swatches: { flexDirection: 'row', marginRight: MATERIAL ? -8 : -4 },
  swatchTarget: {
    width: MATERIAL ? TOUCH : 40,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: { width: 12, height: 12, borderRadius: 6 },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: spacing.screenMargin,
    marginTop: 16,
  },
  action: { flex: 1 },
  stacked: { flexDirection: 'column' },
  exportTitle: { paddingTop: 20 },
  exports: { flexDirection: 'row', gap: 8, marginHorizontal: spacing.screenMargin },
});
