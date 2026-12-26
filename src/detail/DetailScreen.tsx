// Detail (DESIGN.md, "Detail"): top bar (back, Edit, Star, Share), then the hero card, the
// name and type, parsed fields, the raw text, the bytes, the symbol table, scan history, notes,
// "Copy everything as JSON" and Delete. In the wide layout it is embedded in the detail pane
// (no back button), with the code card next to the parsed fields and the text and bytes next
// to the symbol table ("Wide layout extras").
import * as Clipboard from 'expo-clipboard';
import { type Href, Stack, useRouter } from 'expo-router';
import { startTransition, useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Code,
  codeJson,
  type DetailRow,
  displayName,
  formatName,
  getFormat,
  parseCode,
  type ParsedField,
  renderOptionRows,
  type RenderResult,
  type Scan,
  SCAN_SOURCE_LABELS,
  scanTimeLabel,
  symbolRows,
  wrapDetailName,
} from '@/core';
import { forgetCode, recallCode, rememberCodes, sameCode } from '@/data/codeMemory';
import { notifyLibraryChanged, useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { exportSourceFromCode, shareCode, StoredCodeImage } from '@/render';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialogs';
import { ActionRow, GroupedSection } from '@/ui/grouped';
import { hapticSelection, hapticWarning } from '@/ui/haptics';
import { Icon, iconForType } from '@/ui/Icon';
import { KeyboardScrollView } from '@/ui/KeyboardScrollView';
import { NoticeView, useNotice } from '@/ui/Notice';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { useToolbarIcons } from '@/ui/toolbarIcon';
import { TopBarButton } from '@/ui/TopBarButton';
import { Txt } from '@/ui/Txt';
import { fitText } from '@/ui/fitText';
import { monoFontFamily, radii, spacing, typography, useTheme } from '@/ui/theme';

import { hasMainAction, runMainAction } from './mainAction';
import { BytesSection, TextSection } from './RawSections';

const MAX_WIDTH = 700;
const HERO_2D = 206;
/** The embedded pane's width from which sections pair up in two columns. */
const TWO_COLUMN_MIN = 640;
/** The hero card's column in two-column layout: a 260 card plus the screen margins. */
const HERO_COLUMN = 260 + 2 * spacing.screenMargin;
/** A titled grouped section's card starts below its 18 margin, header line and 7 gap. */
const FIELDS_CARD_TOP = 18 + 16 + 7;

function sizePill(code: Code, render: RenderResult | null): string | null {
  if (code.kind === 'created') return render?.ok ? (render.sizeLabel ?? null) : null;
  const v = code.symbol.version?.trim();
  if (!v) return null;
  const qr = code.symbol.zxingFormat === 'QRCode' || code.format === 'qr';
  if (qr && /^\d{1,2}$/.test(v)) {
    const n = 17 + 4 * Number(v);
    return `v${v} · ${n}×${n}`;
  }
  return /^\d+$/.test(v) ? `v${v}` : v.replace(/x/i, '×');
}

function ecPill(code: Code, render: RenderResult | null): string | null {
  const ec =
    code.kind === 'scanned'
      ? code.symbol.ecLevel
      : (code.renderOptions?.eclevel ??
        (render?.ok ? (render.bwipOptions.eclevel as string | undefined) : undefined));
  return ec ? `EC ${ec}` : null;
}

export interface DetailScreenProps {
  id: string;
  /** Wide layout: shown in the detail pane, without a back button. */
  embedded?: {
    /** The code was deleted; the pane should show something else. */
    onDeleted(): void;
  };
  /** Opened over a sheet, and so a sheet too (useInSheet): Close stands in for Back. */
  inSheet?: boolean;
}

export function DetailScreen({ id, embedded, inSheet }: DetailScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const headerOptions = useNativeHeaderOptions();
  const icons = useToolbarIcons(
    { pencil: 'pencil', star: 'star', starOn: 'star-fill', share: 'share', close: 'xmark' },
    colors.text
  );
  const store = useCodeStore();
  const revision = useLibraryRevision();
  const { notice, show } = useNotice();

  // A code the Library (or Create) just listed is shown at once; the store then confirms it.
  const [code, setCode] = useState<Code | null | undefined>(() => recallCode(id));
  // The first frame draws what is on screen; the long sections below it follow.
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setBelow(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const [scans, setScans] = useState<Scan[]>([]);
  const [render, setRender] = useState<RenderResult | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameHeight, setNameHeight] = useState(0);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const pendingNotes = useRef<string | null>(null);
  const [paneWidth, setPaneWidth] = useState(0);

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    void Promise.all([store.getCode(id), store.getScans(id)]).then(([c, s]) => {
      if (cancelled) return;
      if (c) rememberCodes([c]);
      else forgetCode(id);
      setCode((shown) => (c && shown && sameCode(shown, c) ? shown : (c ?? null)));
      setScans((shown) =>
        shown.length === s.length && shown.every((x, i) => x.id === s[i]!.id) ? shown : s
      );
    });
    return () => {
      cancelled = true;
    };
  }, [store, id, revision]);

  // Notes typed but not yet saved are saved when the screen goes away.
  useEffect(
    () => () => {
      const notes = pendingNotes.current;
      if (store && notes !== null) {
        void store.setNotes(id, notes).then(notifyLibraryChanged);
      }
    },
    [store, id]
  );

  // Embedded, a code deleted elsewhere (a swipe in the list) hands the pane back.
  const onMissing = embedded?.onDeleted;
  useEffect(() => {
    if (code === null) onMissing?.();
  }, [code, onMissing]);

  const goBack = () => {
    if (embedded) embedded.onDeleted();
    else if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  // Phone, iOS and Android: the native header, with its own back button.
  const native = NATIVE_HEADER && !embedded;
  const backButton =
    embedded || native ? null : (
      <TopBarButton onPress={goBack} accessibilityLabel="Back">
        <Icon name="chevron-left" size={18} color={colors.text} weight={2.2} />
      </TopBarButton>
    );
  const closeButton = inSheet ? (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button icon={icons.close} accessibilityLabel="Close" onPress={goBack} />
    </Stack.Toolbar>
  ) : null;
  // Measured on the loading view too: on web the loaded view reuses its element, whose size
  // does not change, so it would never report a layout of its own.
  const onLayout = embedded
    ? (e: LayoutChangeEvent) => setPaneWidth(e.nativeEvent.layout.width)
    : undefined;
  const topBarStyle = [
    styles.topBar,
    embedded ? styles.embeddedTopBar : null,
    { paddingTop: insets.top + (embedded ? 8 : 0) },
  ];

  if (!code) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]} onLayout={onLayout}>
        {native ? (
          <>
            <Stack.Screen options={{ ...headerOptions, headerShown: true, title: '' }} />
            {closeButton}
          </>
        ) : (
          <View style={topBarStyle}>{backButton}</View>
        )}
        {code === null && (
          <Txt color={colors.secondaryText} style={styles.missing}>
            Not found
          </Txt>
        )}
      </View>
    );
  }

  const parsed = parseCode(code);
  const shape = getFormat(code.format)?.shape ?? 'matrix';
  const contentWidth = embedded ? paneWidth || windowWidth : Math.min(windowWidth, MAX_WIDTH);
  const twoColumns = !!embedded && contentWidth >= TWO_COLUMN_MIN;
  const heroInner = (twoColumns ? HERO_COLUMN : contentWidth) - 2 * spacing.screenMargin - 32;
  const secrets = parsed.fields.some((f) => f.secret);

  const copy = async (value: string, message = 'Copied') => {
    await Clipboard.setStringAsync(value);
    show(message);
  };

  const toggleStar = async () => {
    if (!store) return;
    hapticSelection();
    await store.setStarred(code.id, !code.starred);
    notifyLibraryChanged();
  };

  const shareText = async () => {
    try {
      await Share.share({ message: code.text });
    } catch {
      await copy(code.text);
    }
  };

  const shareImage = async () => {
    try {
      await shareCode(exportSourceFromCode(code), 'png');
    } catch {
      show('Could not share');
    }
  };

  // The Show code button and a tap on the code itself do the same thing.
  const showCode = () => router.push({ pathname: '/show/[id]', params: { id: code.id } });

  const commitName = async () => {
    if (!store || nameDraft === null) return;
    const value = nameDraft.trim();
    setNameDraft(null);
    if ((code.name ?? '') === value) return;
    await store.rename(code.id, value === '' ? null : value);
    notifyLibraryChanged();
  };

  const commitNotes = async () => {
    if (!store || notesDraft === null) return;
    const value = notesDraft;
    pendingNotes.current = null;
    setNotesDraft(null);
    if (value === code.notes) return;
    await store.setNotes(code.id, value);
    notifyLibraryChanged();
  };

  const edit = () => router.push(`/editor?id=${encodeURIComponent(code.id)}` as Href);

  const mainAction = async () => {
    const message = await runMainAction(parsed, code.text);
    if (message) show(message);
  };

  const remove = async () => {
    if (!store) return;
    const ok = await confirm({
      title: 'Delete this code?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    hapticWarning();
    pendingNotes.current = null;
    await store.deleteCode(code.id);
    notifyLibraryChanged();
    goBack();
  };

  // One secondary line: `QR Code · v6 · 41×41 · EC M` (DESIGN.md, "Detail").
  const specs = [formatName(code.format), sizePill(code, render), ecPill(code, render)].filter(
    (p): p is string => Boolean(p)
  );
  const symbol = symbolRows(
    code,
    render?.ok ? { version: render.version, modules: render.modules } : undefined
  );

  const fieldsTitle = parsed.type === 'text' ? undefined : typeTitle(parsed.label);

  // 1. Hero card
  const hero = (
    <View
      style={[
        styles.hero,
        { backgroundColor: colors.card },
        // Lines the card up with the parsed fields' card beside it.
        twoColumns && { marginTop: fieldsTitle ? FIELDS_CARD_TOP : 18 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show code"
        onPress={showCode}
        style={styles.heroCode}
      >
        {shape === 'matrix' ? (
          <StoredCodeImage
            code={code}
            width={HERO_2D}
            height={HERO_2D}
            onRender={setRender}
            accessibilityLabel={`${formatName(code.format)} code`}
          />
        ) : (
          <StoredCodeImage
            code={code}
            width={Math.min(heroInner, 340)}
            onRender={setRender}
            accessibilityLabel={`${formatName(code.format)} code`}
          />
        )}
      </Pressable>
      <Txt variant="footnote" color={colors.secondaryText} style={styles.specs}>
        {specs.join(' · ')}
      </Txt>
      <View style={styles.heroButtons}>
        <Button
          label="Show code"
          variant="filled"
          fill
          onPress={showCode}
          style={styles.heroButton}
        />
        <Button
          label="Share image"
          fill
          onPress={() => void shareImage()}
          style={styles.heroButton}
        />
      </View>
    </View>
  );

  // 2. Name and type
  const name = displayName(code);
  const nameBlock = (
    <View style={[styles.nameBlock, twoColumns && styles.nameBlockWide]}>
      {nameDraft === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rename ${name}`}
          onPress={() => {
            setNameHeight(0);
            setNameDraft(code.name ?? '');
          }}
        >
          <Text style={[typography.detailTitle, { color: colors.text }]}>
            {wrapDetailName(name, code.name === null && code.parsedType === 'url')}
          </Text>
        </Pressable>
      ) : (
        <TextInput
          accessibilityLabel="Name"
          autoFocus
          value={nameDraft}
          placeholder={code.autoName}
          placeholderTextColor={colors.text}
          multiline
          scrollEnabled={false}
          submitBehavior="blurAndSubmit"
          // react-native-web 0.21 reads only the older prop.
          {...(Platform.OS === 'web' ? { blurOnSubmit: true } : null)}
          onChangeText={(t) => setNameDraft(t.replace(/[\r\n]+/g, ' '))}
          // Native fields grow with their text. react-native-web's does not, so it takes its
          // content's height (inside the keyboard-aware scroll, native would not report it).
          onContentSizeChange={
            Platform.OS === 'web'
              ? (e) => setNameHeight(Math.ceil(e.nativeEvent.contentSize.height))
              : undefined
          }
          onBlur={() => void commitName()}
          onSubmitEditing={() => void commitName()}
          returnKeyType="done"
          style={[
            typography.detailTitle,
            styles.nameInput,
            nameHeight ? { height: nameHeight } : null,
            { color: colors.text },
          ]}
        />
      )}
      <Txt variant="subheadline" color={colors.secondaryText}>
        {parsed.label}
      </Txt>
    </View>
  );

  // 3. Parsed fields and the main action
  const fields = (parsed.fields.length > 0 || hasMainAction(parsed)) && (
    <GroupedSection title={fieldsTitle}>
      {[
        ...parsed.fields.map((f) => (
          <FieldRow
            key={f.key}
            field={f}
            revealed={revealed}
            onReveal={() => setRevealed((r) => !r)}
            onCopy={() => void copy(f.value)}
          />
        )),
        ...(hasMainAction(parsed)
          ? [
              <Pressable
                key="main-action"
                accessibilityRole="button"
                onPress={() => void mainAction()}
                style={({ pressed }) => [
                  styles.mainAction,
                  pressed && { backgroundColor: colors.controlFill },
                ]}
              >
                <Icon name={iconForType(parsed.type)} size={19} color={colors.accentText} />
                <Txt color={colors.accentText}>{parsed.primaryAction?.label}</Txt>
              </Pressable>,
            ]
          : []),
      ]}
    </GroupedSection>
  );

  // 4 and 5. Text and bytes
  const raw = (
    <>
      <TextSection
        text={code.text}
        spans={parsed.spans}
        revealed={revealed || !secrets}
        onCopy={() => void copy(code.text)}
      />
      <BytesSection bytes={code.bytes} />
    </>
  );

  // 6. Symbol, and a created code's options
  const symbolSection = (
    <>
      <GroupedSection title="Symbol">
        {symbol.map((r) => (
          <KeyValueRow key={r.label} row={r} />
        ))}
      </GroupedSection>
      {code.kind === 'created' && (
        <GroupedSection title="Options">
          {renderOptionRows(code.renderOptions).map((r) => (
            <KeyValueRow key={r.label} row={r} />
          ))}
        </GroupedSection>
      )}
    </>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} onLayout={onLayout}>
      {native ? (
        <>
          <Stack.Screen options={{ ...headerOptions, headerShown: true, title: '' }} />
          {closeButton}
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button icon={icons.pencil} accessibilityLabel="Edit" onPress={edit} />
            <Stack.Toolbar.Button
              icon={code.starred ? icons.starOn : icons.star}
              accessibilityLabel={code.starred ? 'Unstar' : 'Star'}
              tintColor={code.starred ? colors.accentText : undefined}
              onPress={() => void toggleStar()}
            />
            <Stack.Toolbar.Button
              icon={icons.share}
              accessibilityLabel="Share"
              onPress={() => void shareText()}
            />
          </Stack.Toolbar>
        </>
      ) : (
        <View style={topBarStyle}>
          {backButton}
          <View style={styles.spacer} />
          <TopBarButton onPress={edit} accessibilityLabel="Edit">
            <Icon name="pencil" size={18} color={colors.text} />
          </TopBarButton>
          <TopBarButton
            onPress={() => void toggleStar()}
            accessibilityLabel={code.starred ? 'Unstar' : 'Star'}
            selected={code.starred}
          >
            <Icon name={code.starred ? 'star-fill' : 'star'} size={19} color={colors.accentText} />
          </TopBarButton>
          <TopBarButton onPress={() => void shareText()} accessibilityLabel="Share">
            <Icon name="share" size={19} color={colors.text} />
          </TopBarButton>
        </View>
      )}

      <KeyboardScrollView
        contentInsetAdjustmentBehavior={native ? 'automatic' : 'never'}
        contentContainerStyle={[
          styles.content,
          embedded && styles.embeddedContent,
          { paddingBottom: (native ? 0 : insets.bottom) + 48 },
        ]}
        keyboardDismissMode="interactive"
      >
        {twoColumns ? (
          <>
            {nameBlock}
            <View style={styles.columns}>
              <View style={styles.heroColumn}>{hero}</View>
              <View style={[styles.column, styles.secondColumn]}>{fields}</View>
            </View>
            {below && (
              <View style={styles.columns}>
                <View style={[styles.column, styles.rawColumn]}>{raw}</View>
                <View style={[styles.column, styles.secondColumn]}>{symbolSection}</View>
              </View>
            )}
          </>
        ) : (
          <>
            {hero}
            {nameBlock}
            {fields}
            {below && raw}
            {below && symbolSection}
          </>
        )}

        {/* 7. Scan history */}
        {below && scans.length > 0 && (
          <GroupedSection title="Scan history">
            {scans.map((s) => (
              <KeyValueRow
                key={s.id}
                row={{
                  label: scanTimeLabel(s.at, new Date()),
                  value: SCAN_SOURCE_LABELS[s.source],
                }}
                secondary
              />
            ))}
          </GroupedSection>
        )}

        {/* 8. Notes */}
        {below && (
          <GroupedSection title="Notes">
            <TextInput
              accessibilityLabel="Notes"
              value={notesDraft ?? code.notes}
              onChangeText={(t) => {
                pendingNotes.current = t;
                setNotesDraft(t);
              }}
              onBlur={() => void commitNotes()}
              placeholder="Add a note"
              placeholderTextColor={colors.secondaryText}
              multiline
              style={[
                typography.body,
                styles.notes,
                fitText(76, fontScale),
                { color: colors.text },
              ]}
            />
          </GroupedSection>
        )}

        {/* 9. JSON and Delete */}
        {below && (
          <GroupedSection>
            <ActionRow
              label="Copy everything as JSON"
              onPress={() => void copy(codeJson(code, scans))}
            />
            <ActionRow label="Delete" destructive onPress={() => void remove()} />
          </GroupedSection>
        )}
      </KeyboardScrollView>
      <NoticeView notice={notice} bottom={insets.bottom + 24} />
    </View>
  );
}

/** "Wi-Fi network" → "Wi-Fi": the section header names the type, not the noun phrase. */
function typeTitle(label: string): string {
  return label.replace(/ network$/, '');
}

function KeyValueRow({ row, secondary = false }: { row: DetailRow; secondary?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.kvRow} accessible>
      <Txt style={styles.kvLabel}>{row.label}</Txt>
      <Txt
        selectable
        color={secondary ? colors.secondaryText : colors.value}
        style={styles.kvValue}
      >
        {row.value}
      </Txt>
    </View>
  );
}

function FieldRow({
  field,
  revealed,
  onReveal,
  onCopy,
}: {
  field: ParsedField;
  revealed: boolean;
  onReveal(): void;
  onCopy(): void;
}) {
  const { colors } = useTheme();
  const masked = field.secret && !revealed;
  return (
    <View style={styles.fieldRow}>
      <Text style={[typography.body, styles.fieldLabel, { color: colors.text }]}>
        {field.label}
      </Text>
      <Text
        selectable={!masked}
        style={[
          typography.body,
          styles.fieldValue,
          { color: colors.value },
          field.secret && { fontFamily: monoFontFamily },
        ]}
      >
        {masked ? '•'.repeat(Math.min(Math.max(field.value.length, 6), 12)) : field.value}
        {field.note ? (
          <Text style={{ color: colors.secondaryText }}>{` (${field.note})`}</Text>
        ) : null}
        {field.zone ? (
          <Text
            style={[typography.secondary, { color: colors.secondaryText }]}
          >{`\n${field.zone}`}</Text>
        ) : null}
      </Text>
      {field.secret ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={revealed ? `Hide ${field.label}` : `Show ${field.label}`}
          onPress={onReveal}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name={revealed ? 'eye-slash' : 'eye'} size={19} color={colors.secondaryText} />
        </Pressable>
      ) : null}
      {field.copyable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copy ${field.label}`}
          onPress={onCopy}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name="copy" size={17} color={colors.accentText} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.screenMargin,
    minHeight: 44,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  embeddedTopBar: { maxWidth: '100%', paddingHorizontal: 24 },
  spacer: { flex: 1 },
  missing: { textAlign: 'center', marginTop: 80 },
  content: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  embeddedContent: { maxWidth: '100%', paddingHorizontal: 8 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flexBasis: 0, minWidth: 0 },
  heroColumn: { width: HERO_COLUMN },
  // Each column's cards keep their own 16 margins; overlapping one margin leaves a 16 gap.
  secondColumn: { flexGrow: 1, marginLeft: -spacing.screenMargin },
  rawColumn: { flexGrow: 1.6 },
  hero: {
    marginTop: 12,
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.heroCard,
    paddingTop: 22,
    paddingHorizontal: 16,
    paddingBottom: 16,
    alignItems: 'center',
    gap: 14,
  },
  heroCode: { alignItems: 'center', justifyContent: 'center' },
  specs: { textAlign: 'center' },
  heroButtons: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  heroButton: { flex: 1 },

  nameBlock: { paddingTop: 20, paddingHorizontal: spacing.sectionHeaderInset, gap: 3 },
  nameBlockWide: { paddingTop: 4 },
  nameInput: {
    padding: 0,
    margin: 0,
    outlineColor: 'transparent',
    outlineWidth: 0,
    textAlignVertical: 'top',
  },
  fieldRow: {
    minHeight: spacing.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.rowPadding,
    paddingRight: 8,
    paddingVertical: 6,
    gap: 6,
  },
  fieldLabel: { flexShrink: 0, marginRight: 8 },
  fieldValue: { flex: 1, textAlign: 'right', paddingRight: 8 },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  mainAction: {
    minHeight: spacing.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.rowPadding,
  },
  kvRow: {
    minHeight: spacing.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 8,
    gap: 12,
  },
  kvLabel: { flexShrink: 0 },
  kvValue: { flex: 1, textAlign: 'right' },
  notes: {
    minHeight: 76,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 12,
    textAlignVertical: 'top',
    outlineColor: 'transparent',
    outlineWidth: 0,
  },
});
