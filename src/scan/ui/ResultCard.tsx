// What Scan shows about the codes it read (DESIGN.md, "Scan"): the single result, the list of
// several codes, the batch tray, and a spinner while a photo is read. On iOS they sit in a native
// sheet (ResultSheet), which draws the background; on Android and web they draw their own card.
// Scan looks the same in both modes, so these use the light colours. The split view has its own
// versions (PaneResults), built from the same rows, buttons and footer.
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { createContext, type ReactNode, use, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/ui/Button';
import { Icon, iconForType } from '@/ui/Icon';
import {
  darkColors,
  font,
  lightColors,
  radii,
  type ThemeColors,
  typography,
  useTheme,
} from '@/ui/theme';

import type { CardAction } from '../cardActions';
import type { SeenCode, TrayEntry } from '../session';

/**
 * What the results are drawn on: a card on the page, the native result sheet (which draws its own
 * background), or the split view's results side.
 */
export const SurfaceContext = createContext<'page' | 'sheet' | 'pane'>('page');

/** iOS 26: the result sheet is the system's Liquid Glass, so its content follows the theme. */
const GLASS_SHEET = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * The card's colours. A card drawn on the page is light in both themes; inside the glass sheet
 * it takes the theme's, as the glass does, and so does the split view.
 */
function useLook(): Look {
  const surface = use(SurfaceContext);
  const { scheme, colors } = useTheme();
  if (surface === 'pane') return themedLook(scheme, colors);
  return surface === 'sheet' && GLASS_SHEET && scheme === 'dark' ? DARK : LIGHT;
}

function CardShell({ children, gap = 14 }: { children: ReactNode; gap?: number }) {
  const { styles } = useLook();
  const inSheet = use(SurfaceContext) === 'sheet';
  return <View style={[inSheet ? styles.sheetBody : styles.card, { gap }]}>{children}</View>;
}

/** A native button, in the colours of what it is on. */
export function PillButton({
  label,
  onPress,
  filled = false,
  flex = 1,
}: {
  label: string;
  onPress(): void;
  filled?: boolean;
  flex?: number;
}) {
  const { scheme } = useLook();
  return (
    <Button
      label={label}
      onPress={onPress}
      variant={filled ? 'filled' : 'tonal'}
      scheme={scheme}
      fill
      style={{ flex }}
    />
  );
}

export interface SingleCardProps {
  code: SeenCode;
  /** The user's label, if they added one. */
  label: string | null;
  actions: readonly CardAction[];
  saved: boolean;
  notice: string | null;
  onAction(action: CardAction): void;
  onDetails(): void;
  onSave(): void;
  onRename(name: string): void;
}

export function SingleCard({
  code,
  label,
  actions,
  saved,
  notice,
  onAction,
  onDetails,
  onSave,
  onRename,
}: SingleCardProps) {
  const { c, styles } = useLook();
  return (
    <CardShell>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Details"
        onPress={onDetails}
        style={styles.header}
      >
        <Icon name={iconForType(code.parsedType)} size={26} color={c.accent} weight={1.9} />
        <View style={styles.titles}>
          <Text numberOfLines={1} style={styles.name}>
            {label || code.name}
          </Text>
          <Text numberOfLines={1} style={styles.secondary}>
            {code.secondary}
          </Text>
        </View>
        <Icon name="chevron-right" size={18} color="#8E8E93" weight={2} />
      </Pressable>

      <View style={styles.actions}>
        {actions.map((a, i) =>
          a.id === 'details' ? (
            <PillButton key="details" label="Details" onPress={onDetails} />
          ) : (
            <PillButton
              key={a.id}
              label={a.label}
              filled={i === 0}
              flex={actionFlex(a)}
              onPress={() => onAction(a)}
            />
          )
        )}
      </View>

      <SavedLine
        name={code.name}
        label={label}
        saved={saved}
        notice={notice}
        onSave={onSave}
        onRename={onRename}
      />
    </CardShell>
  );
}

/** A longer label gets more of the row. */
export function actionFlex(action: CardAction): number {
  return action.label.length > 6 ? 1.5 : 1.1;
}

/** "Saved to Library · Add label", a short notice in its place, or the label being typed. */
export function SavedLine({
  name,
  label,
  saved,
  notice,
  onSave,
  onRename,
}: Pick<SingleCardProps, 'label' | 'saved' | 'notice' | 'onSave' | 'onRename'> & {
  /** The automatic name, which shows until there is a label. */
  name: string;
}) {
  const { c, styles } = useLook();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const commit = () => {
    setEditing(false);
    onRename(draft.trim());
  };

  if (editing) {
    return (
      <TextInput
        autoFocus
        value={draft}
        onChangeText={setDraft}
        placeholder={name}
        placeholderTextColor={c.secondaryText}
        returnKeyType="done"
        onSubmitEditing={commit}
        onBlur={commit}
        accessibilityLabel="Label"
        style={styles.input}
      />
    );
  }
  return (
    <View style={styles.footer}>
      {notice ? (
        <Text style={styles.footerText}>{notice}</Text>
      ) : saved ? (
        <>
          <Icon name="check" size={14} color={c.success} weight={2.2} />
          <Text style={styles.footerText}>Saved to Library</Text>
          <Text style={styles.dot}>·</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setDraft(label ?? '');
              setEditing(true);
            }}
          >
            <Text style={styles.footerLink}>{label ? 'Edit label' : 'Add label'}</Text>
          </Pressable>
        </>
      ) : (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onSave}>
          <Text style={styles.footerLink}>Save to Library</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Rows of the several-codes list in view at once: the half row shows that the list scrolls. */
const LIST_ROWS = 3.5;
const LIST_GAP = 4;
/** A row at the default text size, until the first one has been measured. */
const ROW_HEIGHT = 62;

export interface MultiCardProps {
  codes: readonly SeenCode[];
  selected: number;
  savedAll: boolean;
  onSelect(index: number): void;
  onOpen(): void;
  onSaveAll(): void;
}

export function MultiCard({
  codes,
  selected,
  savedAll,
  onSelect,
  onOpen,
  onSaveAll,
}: MultiCardProps) {
  const { styles } = useLook();
  const inSheet = use(SurfaceContext) === 'sheet';
  // Measured, so the half row stays a half row at any text size.
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT);
  const listHeight = Math.floor(LIST_ROWS) * (rowHeight + LIST_GAP) + (LIST_ROWS % 1) * rowHeight;
  return (
    <View style={[inSheet ? styles.sheetBody : styles.card, styles.multi]}>
      <ScrollView
        style={{ maxHeight: listHeight }}
        contentContainerStyle={{ gap: LIST_GAP }}
        bounces={false}
      >
        {codes.map((code, i) => (
          <NumberedRow
            key={code.key}
            code={code}
            number={i + 1}
            selected={i === selected}
            onPress={() => onSelect(i)}
            onLayout={i === 0 ? (e) => setRowHeight(e.nativeEvent.layout.height) : undefined}
          />
        ))}
      </ScrollView>
      <View style={styles.multiActions}>
        <MultiActions
          count={codes.length}
          selected={selected}
          savedAll={savedAll}
          onOpen={onOpen}
          onSaveAll={onSaveAll}
        />
      </View>
    </View>
  );
}

/** One of several codes, with the number on its outline; tinted while it is the selected one. */
export function NumberedRow({
  code,
  number,
  selected,
  onPress,
  onLayout,
}: {
  code: SeenCode;
  number: number;
  selected: boolean;
  onPress(): void;
  onLayout?(e: LayoutChangeEvent): void;
}) {
  const { c, styles } = useLook();
  return (
    <Pressable
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.multiRow, selected && { backgroundColor: c.accentTint }]}
    >
      <View style={[styles.number, { backgroundColor: c.controlFill }]}>
        <Text style={[styles.numberText, { color: selected ? c.accent : c.value }]}>{number}</Text>
      </View>
      <View style={styles.titles}>
        <Text numberOfLines={1} style={styles.rowName}>
          {code.name}
        </Text>
        <Text numberOfLines={1} style={styles.secondary}>
          {code.secondary}
        </Text>
      </View>
      {selected && <Icon name="chevron-right" size={18} color="#8E8E93" weight={2} />}
    </Pressable>
  );
}

/** Open the selected code, or save them all. */
export function MultiActions({
  count,
  selected,
  savedAll,
  onOpen,
  onSaveAll,
}: Pick<MultiCardProps, 'selected' | 'savedAll' | 'onOpen' | 'onSaveAll'> & { count: number }) {
  const { c, styles } = useLook();
  return (
    <View style={styles.actions}>
      <PillButton label={`Open ${selected + 1}`} filled onPress={onOpen} />
      {savedAll ? (
        <View style={[styles.pill, styles.savedPill]}>
          <Icon name="check" size={16} color={c.success} weight={2.2} />
          <Text style={[typography.button, { color: c.text }]}>Saved</Text>
        </View>
      ) : (
        <PillButton label={`Save all ${count}`} onPress={onSaveAll} />
      )}
    </View>
  );
}

export interface BatchTrayProps {
  entries: readonly TrayEntry[];
  onDone(): void;
}

export const batchTitle = (n: number) => `Batch · ${n} ${n === 1 ? 'code' : 'codes'}`;

export function BatchTray({ entries, onDone }: BatchTrayProps) {
  const { styles, scheme } = useLook();
  return (
    <CardShell gap={10}>
      <View style={styles.trayHeader}>
        <Text style={styles.name}>{batchTitle(entries.length)}</Text>
        <Button label="Done" variant="plain" scheme={scheme} onPress={onDone} />
      </View>
      <ScrollView style={styles.trayList} bounces={false}>
        {entries.map((e) => (
          <View key={e.code.key} style={styles.trayRow}>
            <Text numberOfLines={1} style={styles.trayText}>
              {e.code.name}
            </Text>
            <Text style={styles.trayFormat}>{e.code.formatName}</Text>
            <Text style={styles.trayFormat}>{`×${e.count}`}</Text>
          </View>
        ))}
      </ScrollView>
    </CardShell>
  );
}

/** A one-line message in the card's place ("No code found"). */
export function NoticeCard({ text }: { text: string }) {
  const { styles } = useLook();
  return (
    <CardShell>
      <Text style={[styles.secondary, font('subheadline'), { textAlign: 'center' }]}>{text}</Text>
    </CardShell>
  );
}

/** In the card's place while a photo is being read. */
export function ReadingCard() {
  const { c, styles } = useLook();
  return (
    <CardShell>
      <ActivityIndicator color={c.secondaryText} style={styles.reading} />
    </CardShell>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.card,
      borderRadius: radii.resultSheet,
      padding: 16,
      boxShadow: '0 18px 50px rgba(0,0,0,0.45)',
    },
    // The native sheet pads to its own corners; the content keeps the card's inner spacing.
    sheetBody: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 12 },
    multi: { gap: 4 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    titles: { flex: 1, minWidth: 0, gap: 2 },
    name: { ...font('headline'), color: c.text },
    rowName: { ...font('body'), color: c.text },
    secondary: { ...font('footnote'), color: c.secondaryText },
    actions: { flexDirection: 'row', gap: 8 },
    multiActions: { paddingHorizontal: 2, paddingTop: 6 },
    pill: {
      minHeight: 46,
      paddingVertical: 8,
      borderRadius: radii.capsule,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 10,
    },
    savedPill: { flex: 1, backgroundColor: c.controlFill },
    footer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2, minHeight: 18 },
    footerText: { ...font('footnote'), color: c.secondaryText },
    footerLink: { ...font('footnote'), color: c.accent },
    dot: { ...font('footnote'), color: '#C7C7CC' },
    input: {
      ...font('body'),
      height: 40,
      borderRadius: 10,
      backgroundColor: c.controlFill,
      paddingHorizontal: 12,
      paddingVertical: 0,
      color: c.text,
    },
    multiRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 10,
      borderRadius: 18,
    },
    number: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numberText: { ...font('footnote', 'emphasized') },
    trayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    trayList: { maxHeight: 4 * 38 },
    trayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: '#E5E5EA',
    },
    trayText: { ...font('subheadline'), flex: 1, minWidth: 0, color: c.text },
    trayFormat: { ...font('footnote'), color: c.secondaryText },
    // The height of a notice's line, so the card keeps its size when the notice replaces it.
    reading: { height: 20 },
  });

interface Look {
  scheme: 'light' | 'dark';
  c: ThemeColors;
  styles: ReturnType<typeof makeStyles>;
}

const LIGHT: Look = { scheme: 'light', c: lightColors, styles: makeStyles(lightColors) };
const DARK: Look = { scheme: 'dark', c: darkColors, styles: makeStyles(darkColors) };

// One set of styles for each set of theme colours (Android's follow the wallpaper).
const themed = new WeakMap<ThemeColors, Look>();

function themedLook(scheme: Look['scheme'], c: ThemeColors): Look {
  let look = themed.get(c);
  if (!look) {
    look = { scheme, c, styles: makeStyles(c) };
    themed.set(c, look);
  }
  return look;
}
