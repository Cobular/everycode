// The Editor (DESIGN.md, "Editor"): Cancel, the title and Save; the live preview with its
// pills; Name; the data type's fields; Symbol (format, error correction, size, colours, quiet
// zone); the payload; Share, PNG · SVG · PDF and Print. All state lives in src/core/editor.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CODE_COLOR_PRESETS,
  colorProblem,
  dataTypeInfo,
  duplicateEditor,
  editorFromCode,
  editorRoute,
  editorTitle,
  encodedBytes,
  errorCorrectionChoices,
  FIELD_SPECS,
  type EditorState,
  type FieldSpec,
  formatName,
  formatToRemember,
  getFormat,
  namePlaceholder,
  newEditor,
  newEditorForFormat,
  previewPills,
  renderInput,
  type SaveAction,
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
  payloadEntry,
  toggleSign,
  type PayloadEntry,
} from '@/core';
import { notifyLibraryChanged, useCodeStore, useStoreState } from '@/data/StoreProvider';
import {
  CodeImage,
  exportCode,
  type ExportKind,
  printCode,
  renderCached,
  shareCode,
} from '@/render';
import { useSettings } from '@/settings/SettingsProvider';
import { notify } from '@/ui/dialogs';
import { fieldToDate } from '@/core/date-fields';
import { Icon } from '@/ui/Icon';
import { KeyboardScrollView } from '@/ui/KeyboardScrollView';
import { MenuRow } from '@/ui/grouped';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { font, monoFontFamily, radii, spacing, typography, useTheme } from '@/ui/theme';
import { ToolbarTextButton } from '@/ui/ToolbarTextButton';
import { handOffSavedCode } from '@/wide/savedCode';
import { useIsWide } from '@/wide/useIsWide';

import {
  BarButton,
  CapsuleButton,
  Card,
  type Choice,
  EyeIcon,
  SectionHeader,
  Segmented,
  Separator,
  LIQUID_GLASS,
} from './controls';
import { useToolbarIcons } from '@/ui/toolbarIcon';
import { GlassSurface } from '@/ui/GlassButton';
import { Txt } from '@/ui/Txt';

import { DateField, HAS_DATE_PICKER } from './DateField';
import { useEditorSession } from './EditorSession';
import { EventTimePicker } from './EventTimePicker';
import { openFormatMemory } from './formatMemory';

type TextInputRef = ComponentRef<typeof TextInput>;

const FIELDS_HEADER: Partial<Record<EditorState['type'], string>> = {
  wifi: 'Network',
  bytes: 'Bytes',
};

const PLACEHOLDERS: Partial<Record<FieldSpec['kind'], string>> = {
  url: 'example.com',
  email: 'name@example.com',
  number: '0.0',
  yymmdd: 'YYMMDD',
  hex: '48 65 6C 6C 6F',
};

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
      void lastFormats.then(
        (last) => !cancelled && setState(newEditor(route.type, { lastFormats: last, quietZone }))
      );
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
  return <EditorForm state={state} top={top} onClose={close} />;
}

function EditorForm({ state, top, onClose }: { state: EditorState; top: number; onClose(): void }) {
  const router = useRouter();
  const store = useCodeStore();
  const { setState } = useEditorSession();
  const { colors } = useTheme();
  const headerOptions = useNativeHeaderOptions();
  const icons = useToolbarIcons({ close: 'xmark' }, colors.text);
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const [busy, setBusy] = useState(false);
  const payloadInput = useRef<TextInputRef>(null);

  const update = (fn: (s: EditorState) => EditorState) => setState((s) => (s ? fn(s) : s));

  const input = useMemo(() => renderInput(state), [state]);
  const rendered = useMemo(() => renderCached(input), [input]);
  const empty = state.payload.trim() === '';
  const actions = saveActions(state);
  const primary: SaveAction = actions[0];
  const source = { ...input, name: state.name.trim() || namePlaceholder(state) };

  const save = async (action: SaveAction) => {
    if (busy || !store) return;
    const req = saveRequest(state, action);
    if (!req.ok) {
      notify(
        empty ? 'Nothing to save yet' : 'Can’t save this code',
        empty ? undefined : req.message
      );
      return;
    }
    setBusy(true);
    try {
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
      if (wide) {
        // The wide layout has no full-screen Detail: back in the shell, the code opens in the
        // detail pane, selected in the list.
        handOffSavedCode(code);
        if (router.canGoBack()) router.back();
        else router.replace('/library');
      } else {
        router.dismissTo({ pathname: '/code/[id]', params: { id: code.id } });
      }
    } catch (e) {
      notify('Can’t save this code', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const run = (task: () => Promise<unknown>) => {
    if (!rendered.ok) return;
    task().catch((e: unknown) =>
      notify('Something went wrong', e instanceof Error ? e.message : String(e))
    );
  };
  const exportAs = (kind: ExportKind) =>
    run(() => (Platform.OS === 'web' ? exportCode(source, kind) : shareCode(source, kind)));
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
      <KeyboardScrollView
        contentInsetAdjustmentBehavior={NATIVE_HEADER ? 'automatic' : 'never'}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        keyboardDismissMode="interactive"
      >
        <Preview state={state} />
        {state.mode === 'edit-scanned' ? (
          <Text style={[styles.note, { backgroundColor: colors.accentTint, color: colors.text }]}>
            The original stays as scanned.
          </Text>
        ) : null}

        <SectionHeader title="Name" />
        <Card>
          <TextInput
            value={state.name}
            onChangeText={(v) => update((s) => setName(s, v))}
            placeholder={namePlaceholder(state)}
            placeholderTextColor={colors.secondaryText}
            accessibilityLabel="Code name"
            style={[typography.body, styles.nameInput, NO_OUTLINE, { color: colors.text }]}
          />
        </Card>

        <SectionHeader title={FIELDS_HEADER[state.type] ?? dataTypeInfo(state.type).title} />
        <Card style={!state.fieldsInSync && styles.outOfSync}>
          {FIELD_SPECS[state.type].map((spec, i) => (
            <View key={spec.key}>
              {i > 0 && <Separator />}
              <Field
                spec={spec}
                state={state}
                onChange={(v) => update((s) => setField(s, spec.key, v))}
              />
            </View>
          ))}
        </Card>

        <SectionHeader title="Symbol" />
        <SymbolOptions state={state} update={update} />

        <SectionHeader title="Payload" />
        <Card>
          <FieldTapArea input={payloadInput} style={styles.payloadRow}>
            <TextInput
              ref={payloadInput}
              value={state.payload}
              onChangeText={(v) => update((s) => setPayload(s, v))}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              {...PAYLOAD_KEYBOARD[payloadEntry(state.format)]}
              spellCheck={false}
              accessibilityLabel="Payload"
              placeholder="Text to encode"
              placeholderTextColor={colors.secondaryText}
              style={[styles.payloadInput, NO_OUTLINE, { color: colors.text }]}
            />
            <Text style={[typography.secondary, { color: colors.secondaryText }]}>
              {encodedBytes(state).length} bytes
              {state.fieldsInSync ? '' : ' · fields can’t follow'}
            </Text>
          </FieldTapArea>
        </Card>

        <View style={styles.actions}>
          <CapsuleButton
            disabled={!rendered.ok}
            onPress={() => run(() => shareCode(source, 'png'))}
          >
            Share
          </CapsuleButton>
          <CapsuleButton disabled={!rendered.ok} style={styles.exportCapsule}>
            {(['png', 'svg', 'pdf'] as const).map((kind, i) => (
              <View key={kind} style={styles.exportPart}>
                {i > 0 && (
                  <Text style={[styles.exportText, { color: colors.secondaryText }]}>·</Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Export ${kind.toUpperCase()}`}
                  disabled={!rendered.ok}
                  hitSlop={{ top: 12, bottom: 12, left: 2, right: 2 }}
                  onPress={() => exportAs(kind)}
                >
                  {({ pressed }) => (
                    <Text
                      style={[
                        styles.exportText,
                        { color: colors.text, opacity: pressed ? 0.5 : 1 },
                      ]}
                    >
                      {kind.toUpperCase()}
                    </Text>
                  )}
                </Pressable>
              </View>
            ))}
          </CapsuleButton>
          <CapsuleButton disabled={!rendered.ok} onPress={() => run(() => printCode(source))}>
            Print
          </CapsuleButton>
        </View>
        {actions.includes('save-as-copy') && primary !== 'save-as-copy' ? (
          <View style={styles.actions}>
            <CapsuleButton
              accent
              disabled={busy || !store || !rendered.ok}
              onPress={() => void save('save-as-copy')}
            >
              Save as copy
            </CapsuleButton>
          </View>
        ) : null}
      </KeyboardScrollView>
    </View>
  );
}

function Preview({ state }: { state: EditorState }) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const input = useMemo(() => renderInput(state), [state]);
  const rendered = useMemo(() => renderCached(input), [input]);
  const shape = getFormat(state.format)?.shape ?? 'matrix';
  const box =
    shape === 'matrix'
      ? { width: 196, height: 196 }
      : { width: Math.min(300, screen - 2 * spacing.screenMargin - 32), height: 150 };
  const empty = state.payload.trim() === '';
  return (
    <View style={[styles.preview, { backgroundColor: colors.card }]}>
      <CodeImage
        {...input}
        width={box.width}
        height={box.height}
        style={styles.previewTile}
        accessibilityLabel={`${formatName(state.format)} preview`}
      />
      <View style={styles.pills}>
        {[previewPills(state, rendered).join(' · ')].map((p) => (
          <Txt key={p} variant="footnote" color={colors.secondaryText}>
            {p}
          </Txt>
        ))}
      </View>
      {!rendered.ok && !empty ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.secondary, styles.error, { color: colors.destructive }]}
        >
          {rendered.message}
        </Text>
      ) : null}
    </View>
  );
}

function SymbolOptions({
  state,
  update,
}: {
  state: EditorState;
  update(fn: (s: EditorState) => EditorState): void;
}) {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const ec = errorCorrectionChoices(state.format);
  const sizes = sizeChoices(state.format);
  const rendered = useMemo(() => renderCached(renderInput(state)), [state]);
  const ecNow = ec.find((l) => l.value === state.options.eclevel);
  const sizeLabel =
    state.options.version === null
      ? rendered.ok && rendered.sizeLabel
        ? `Auto · ${rendered.sizeLabel}`
        : 'Auto'
      : (sizes.find((s) => s.value === state.options.version)?.label ?? state.options.version);
  const problem = colorProblem(state);
  const ecOptions: Choice<string>[] = ec.map((l) => ({ value: l.value, label: l.label }));

  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Format, ${formatName(state.format)}`}
        onPress={() => router.push('/editor/formats')}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.controlFill }]}
      >
        <Text style={[typography.body, styles.flex, { color: colors.text }]}>Format</Text>
        <Text style={[typography.body, { color: colors.secondaryText }]} numberOfLines={1}>
          {formatName(state.format)}
        </Text>
        <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
      </Pressable>

      {ec.length > 0 ? (
        <>
          <Separator />
          {ec.length <= 5 ? (
            <View style={styles.stackRow}>
              <View style={styles.labelLine}>
                <Txt>Error correction</Txt>
                {ecNow?.recovery ? (
                  <Txt variant="footnote" color={colors.secondaryText}>
                    Recovers {ecNow.recovery}
                  </Txt>
                ) : null}
              </View>
              <Segmented
                options={ecOptions}
                value={state.options.eclevel}
                onChange={(v) => update((s) => setErrorCorrection(s, v))}
                accessibilityLabel="Error correction"
              />
            </View>
          ) : (
            <MenuRow
              label="Error correction"
              detail={ecNow?.recovery ? `Recovers ${ecNow.recovery}` : undefined}
              options={ecOptions}
              value={state.options.eclevel}
              onChange={(v) => update((s) => setErrorCorrection(s, v))}
            />
          )}
        </>
      ) : null}

      {sizes.length > 1 ? (
        <>
          <Separator />
          <MenuRow
            label="Size"
            options={sizes.map((z) => ({ value: z.value ?? 'auto', label: z.label }))}
            value={state.options.version ?? 'auto'}
            valueLabel={sizeLabel}
            onChange={(v) => update((s) => setSize(s, v === 'auto' ? null : v))}
          />
        </>
      ) : null}

      <Separator />
      <View style={styles.row}>
        <Text style={[typography.body, styles.flex, { color: colors.text }]}>Colors</Text>
        <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Colors">
          {CODE_COLOR_PRESETS.map((p) => {
            const on =
              p.bar === state.options.barcolor && p.background === state.options.backgroundcolor;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="radio"
                accessibilityLabel={p.id}
                accessibilityState={{ checked: on }}
                hitSlop={3}
                onPress={() => update((s) => setColors(s, p.bar, p.background))}
                style={[styles.swatchRing, { borderColor: on ? colors.accentText : 'transparent' }]}
              >
                {LIQUID_GLASS ? (
                  <GlassSurface tone={scheme} interactive style={styles.swatchGlass}>
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: `#${p.background}`, borderColor: colors.separator },
                      ]}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: `#${p.bar}` }]} />
                    </View>
                  </GlassSurface>
                ) : (
                  <View
                    style={[
                      styles.swatch,
                      { backgroundColor: `#${p.background}`, borderColor: colors.separator },
                    ]}
                  >
                    <View style={[styles.swatchDot, { backgroundColor: `#${p.bar}` }]} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
      {problem ? (
        <Text style={[typography.secondary, styles.inlineProblem, { color: colors.destructive }]}>
          {problem}
        </Text>
      ) : null}

      <Separator />
      <View style={styles.row}>
        <Text style={[typography.body, styles.flex, { color: colors.text }]}>Quiet zone</Text>
        <Switch
          accessibilityLabel="Quiet zone"
          value={state.options.quietZone}
          onValueChange={(v) => update((s) => setQuietZone(s, v))}
          trackColor={{ true: colors.switchOn, false: colors.searchField }}
          thumbColor="#FFFFFF"
          {...{ activeThumbColor: '#FFFFFF' }}
        />
      </View>
    </Card>
  );
}

const PAYLOAD_KEYBOARD: Record<PayloadEntry, Partial<TextInputProps>> = {
  digits: { keyboardType: 'number-pad' },
  'digits-dashes': { keyboardType: 'numbers-and-punctuation', autoCapitalize: 'characters' },
  capitals: { autoCapitalize: 'characters' },
  text: {},
};

function keyboardFor(kind: FieldSpec['kind']): Partial<TextInputProps> {
  switch (kind) {
    case 'url':
      return { keyboardType: 'url', autoCapitalize: 'none', autoCorrect: false };
    case 'email':
      return { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false };
    case 'phone':
      return { keyboardType: 'phone-pad', autoCorrect: false };
    case 'number':
      // A number pad. Android's has a minus key; iOS's and the web's don't, so the field
      // gets a ± key there (SIGN_KEY).
      return {
        keyboardType: Platform.OS === 'android' ? 'numeric' : 'decimal-pad',
        autoCorrect: false,
      };
    case 'digits':
    case 'yymmdd':
      return { keyboardType: 'number-pad', autoCorrect: false };
    case 'hex':
      return { autoCapitalize: 'characters', autoCorrect: false, spellCheck: false };
    case 'datetime':
      // The web's typed event time (iOS and Android pick it): maskEventTime adds the dashes,
      // space and colon.
      return { keyboardType: 'number-pad', autoCorrect: false };
    case 'secret':
      return { autoCapitalize: 'none', autoCorrect: false, spellCheck: false };
    default:
      return {};
  }
}

function Field({
  spec,
  state,
  onChange,
}: {
  spec: FieldSpec;
  state: EditorState;
  onChange(value: string | boolean): void;
}) {
  const { colors, scheme } = useTheme();
  const [revealed, setRevealed] = useState(false);
  const input = useRef<TextInputRef>(null);
  const value = state.fields[spec.key];

  if (spec.kind === 'toggle') {
    return (
      <View style={styles.row}>
        <Text style={[typography.body, styles.flex, { color: colors.text }]}>{spec.label}</Text>
        <Switch
          accessibilityLabel={spec.label}
          value={value === true}
          onValueChange={onChange}
          trackColor={{ true: colors.switchOn, false: colors.searchField }}
          thumbColor="#FFFFFF"
          {...{ activeThumbColor: '#FFFFFF' }}
        />
      </View>
    );
  }

  if (spec.kind === 'choice') {
    return (
      <View style={styles.stackRow}>
        <Text style={[typography.body, { color: colors.text }]}>{spec.label}</Text>
        <Segmented
          options={spec.options ?? []}
          value={typeof value === 'string' ? value : null}
          onChange={onChange}
          accessibilityLabel={spec.label}
        />
      </View>
    );
  }

  // Native date pickers on iOS and Android; the web types digits into a masked field below.
  if (spec.kind === 'datetime' && Platform.OS !== 'web') {
    const start = state.fields.start;
    return (
      <FieldShell label={spec.label} fitLabel>
        <EventTimePicker
          label={spec.label}
          field={spec.key === 'end' ? 'end' : 'start'}
          value={typeof value === 'string' ? value : ''}
          start={typeof start === 'string' ? start : ''}
          allDay={state.fields.allDay === true}
          onChange={onChange}
        />
      </FieldShell>
    );
  }

  const text = typeof value === 'string' ? value : '';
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
  const placeholder =
    spec.kind === 'datetime'
      ? state.fields.allDay === true
        ? 'YYYY-MM-DD'
        : 'YYYY-MM-DD HH:MM'
      : PLACEHOLDERS[spec.kind];

  if (spec.kind === 'multiline' || spec.kind === 'hex') {
    return (
      <FieldShell label={spec.label} stacked input={input}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={onChange}
          multiline
          accessibilityLabel={spec.label}
          placeholder={placeholder}
          placeholderTextColor={colors.secondaryText}
          {...keyboardFor(spec.kind)}
          style={[
            spec.kind === 'hex' ? styles.monoInput : typography.body,
            styles.multiline,
            NO_OUTLINE,
            { color: colors.text },
          ]}
        />
      </FieldShell>
    );
  }

  return (
    <FieldShell label={spec.label} input={input}>
      <TextInput
        ref={input}
        value={text}
        onChangeText={
          spec.kind === 'datetime'
            ? (v) => onChange(maskEventTime(v, state.fields.allDay === true))
            : onChange
        }
        accessibilityLabel={spec.label}
        placeholder={placeholder}
        placeholderTextColor={colors.secondaryText}
        secureTextEntry={spec.kind === 'secret' && !revealed}
        {...keyboardFor(spec.kind)}
        style={[typography.body, styles.inlineInput, NO_OUTLINE, { color: colors.text }]}
      />
      {spec.kind === 'number' && SIGN_KEY ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Make ${spec.label.toLowerCase()} positive or negative`}
          onPress={() => onChange(toggleSign(text))}
          hitSlop={6}
          style={({ pressed }) =>
            LIQUID_GLASS
              ? styles.signKeyGlass
              : [
                  styles.signKey,
                  { backgroundColor: colors.controlFill, opacity: pressed ? 0.6 : 1 },
                ]
          }
        >
          {LIQUID_GLASS ? (
            <GlassSurface tone={scheme} interactive style={styles.signKeySurface}>
              <Text style={[typography.body, { color: colors.text }]}>±</Text>
            </GlassSurface>
          ) : (
            <Text style={[typography.body, { color: colors.text }]}>±</Text>
          )}
        </Pressable>
      ) : null}
      {spec.kind === 'secret' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          onPress={() => setRevealed((r) => !r)}
          style={styles.reveal}
        >
          <EyeIcon open={revealed} color={colors.secondaryText} />
        </Pressable>
      ) : null}
    </FieldShell>
  );
}

/**
 * A row that belongs to a text field: a tap on its label or padding focuses the field. Screen
 * readers go straight to the field, which has the row's name.
 */
function FieldTapArea({
  input,
  style,
  children,
}: {
  input: RefObject<TextInputRef | null>;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessible={false}
      focusable={false}
      tabIndex={-1}
      onPress={() => input.current?.focus()}
      style={style}
    >
      {children}
    </Pressable>
  );
}

function FieldShell({
  label,
  stacked = false,
  fitLabel = false,
  input,
  children,
}: {
  label: string;
  stacked?: boolean;
  /** Size the label to its text, leaving the row to a wide control (the date pickers). */
  fitLabel?: boolean;
  /** The row's text field; none for a picker. */
  input?: RefObject<TextInputRef | null>;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const style = stacked
    ? styles.stackRow
    : [styles.row, styles.fieldRow, fitLabel && styles.pickerRow];
  const content = (
    <>
      <Text
        style={
          stacked
            ? [typography.secondary, { color: colors.secondaryText }]
            : [
                typography.body,
                fitLabel ? styles.fitLabel : styles.fieldLabel,
                { color: colors.text },
              ]
        }
      >
        {label}
      </Text>
      {children}
    </>
  );
  return input ? (
    <FieldTapArea input={input} style={style}>
      {content}
    </FieldTapArea>
  ) : (
    <View style={style}>{content}</View>
  );
}

/** iOS and web number pads have no minus key. */
const SIGN_KEY = Platform.OS !== 'android';

// Web draws a focus ring around inputs; the card is the field here, as on iOS. React Native's
// types only know solid, dotted and dashed outlines.
const NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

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
  navTitle: { ...font('headline'), flex: 1, textAlign: 'center' },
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
  previewTile: { borderRadius: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  error: { textAlign: 'center' },
  note: {
    marginHorizontal: spacing.screenMargin,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    overflow: 'hidden',
    ...font('footnote'),
  },
  nameInput: { minHeight: spacing.rowMinHeight, paddingHorizontal: spacing.rowPadding },
  outOfSync: { opacity: 0.5 },
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldRow: { gap: 12, paddingRight: 8 },
  // A picker has no padding of its own, as a text field does: it ends where the switches do.
  pickerRow: { paddingRight: spacing.rowPadding },
  fieldLabel: { width: 128, flexShrink: 0 },
  fitLabel: { flexShrink: 0 },
  inlineInput: { flex: 1, minWidth: 0, textAlign: 'right', minHeight: 36, paddingRight: 8 },
  multiline: { minHeight: 44, textAlignVertical: 'top', paddingVertical: 4 },
  monoInput: { fontFamily: monoFontFamily, fontSize: font('footnote').fontSize, lineHeight: 20 },
  reveal: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  signKey: {
    marginLeft: 8,
    minWidth: 36,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signKeyGlass: { marginLeft: 8 },
  signKeySurface: { minWidth: 36, height: 30, borderRadius: 15 },
  stackRow: { paddingHorizontal: spacing.rowPadding, paddingVertical: 12, gap: 8 },
  labelLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bleed: { marginHorizontal: -spacing.rowPadding },
  sizeChips: { paddingBottom: 12 },
  flex: { flex: 1 },
  swatches: { flexDirection: 'row', gap: 4 },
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
  swatchGlass: { width: 28, height: 28, borderRadius: 14 },
  swatchDot: { width: 12, height: 12, borderRadius: 6 },
  inlineProblem: { paddingHorizontal: spacing.rowPadding, paddingBottom: 10 },
  payloadRow: { paddingHorizontal: spacing.rowPadding, paddingVertical: 12, gap: 8 },
  payloadInput: {
    fontFamily: monoFontFamily,
    fontSize: font('footnote').fontSize,
    lineHeight: 19,
    minHeight: 40,
    textAlignVertical: 'top',
    padding: 0,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: spacing.screenMargin,
    marginTop: 16,
  },
  exportCapsule: { flex: 1.35, gap: 4 },
  exportPart: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  exportText: typography.button,
});
