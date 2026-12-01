// The cards at the bottom of Scan (DESIGN.md, "Scan"): the single result card, the list of
// several codes, and the batch tray. Scan looks the same in both modes, so these always use
// the light card colours over the dark camera.
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon, iconForType } from '@/ui/Icon';
import { lightColors as c, radii } from '@/ui/theme';

import type { CardAction } from '../cardActions';
import type { SeenCode, TrayEntry } from '../session';

function CardShell({ children, gap = 14 }: { children: ReactNode; gap?: number }) {
  return <View style={[styles.card, { gap }]}>{children}</View>;
}

function PillButton({
  label,
  onPress,
  filled = false,
  flex = 1,
  icon,
}: {
  label: string;
  onPress(): void;
  filled?: boolean;
  flex?: number;
  icon?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { flex, backgroundColor: filled ? c.accent : c.controlFill, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      {icon}
      <Text numberOfLines={1} style={[styles.pillText, { color: filled ? c.onAccent : c.text }]}>
        {label}
      </Text>
    </Pressable>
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
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const commit = () => {
    setEditing(false);
    onRename(draft.trim());
  };

  return (
    <CardShell>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Details"
        onPress={onDetails}
        style={styles.header}
      >
        <View style={styles.tile}>
          <Icon name={iconForType(code.parsedType)} size={24} color={c.accent} weight={1.9} />
        </View>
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
              flex={a.label.length > 6 ? 1.5 : 1.1}
              onPress={() => onAction(a)}
            />
          )
        )}
      </View>

      {editing ? (
        <TextInput
          autoFocus
          value={draft}
          onChangeText={setDraft}
          placeholder={code.name}
          placeholderTextColor={c.secondaryText}
          returnKeyType="done"
          onSubmitEditing={commit}
          onBlur={commit}
          accessibilityLabel="Label"
          style={styles.input}
        />
      ) : (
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
      )}
    </CardShell>
  );
}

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
  return (
    <View style={[styles.card, styles.multi]}>
      <ScrollView style={styles.list} contentContainerStyle={{ gap: 4 }} bounces={false}>
        {codes.map((code, i) => {
          const on = i === selected;
          return (
            <Pressable
              key={code.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(i)}
              style={[styles.multiRow, on && { backgroundColor: c.accentTint }]}
            >
              <View style={[styles.number, { backgroundColor: on ? c.accent : c.controlFill }]}>
                <Text style={[styles.numberText, { color: on ? '#FFFFFF' : c.value }]}>
                  {i + 1}
                </Text>
              </View>
              <View style={styles.titles}>
                <Text numberOfLines={1} style={[styles.name, { fontSize: 16 }]}>
                  {code.name}
                </Text>
                <Text numberOfLines={1} style={styles.secondary}>
                  {code.secondary}
                </Text>
              </View>
              {on && <Icon name="chevron-right" size={18} color="#8E8E93" weight={2} />}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={[styles.actions, { paddingHorizontal: 2, paddingTop: 6 }]}>
        <PillButton label={`Open ${selected + 1}`} filled onPress={onOpen} />
        {savedAll ? (
          <View style={[styles.pill, styles.savedPill]}>
            <Icon name="check" size={16} color={c.success} weight={2.2} />
            <Text style={[styles.pillText, { color: c.text }]}>Saved</Text>
          </View>
        ) : (
          <PillButton label={`Save all ${codes.length}`} onPress={onSaveAll} />
        )}
      </View>
    </View>
  );
}

export function BatchTray({ entries, onDone }: { entries: readonly TrayEntry[]; onDone(): void }) {
  const n = entries.length;
  return (
    <CardShell gap={10}>
      <View style={styles.trayHeader}>
        <Text style={styles.name}>{`Batch · ${n} ${n === 1 ? 'code' : 'codes'}`}</Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onDone}>
          <Text style={[styles.footerLink, { fontSize: 15 }]}>Done</Text>
        </Pressable>
      </View>
      <ScrollView style={styles.trayList} bounces={false}>
        {entries.map((e) => (
          <View key={e.code.key} style={styles.trayRow}>
            <Text numberOfLines={1} style={styles.trayText}>
              {e.code.name}
            </Text>
            <Text style={styles.trayFormat}>{e.code.formatName}</Text>
            <View style={styles.count}>
              <Text style={styles.countText}>{`×${e.count}`}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </CardShell>
  );
}

/** A one-line message in the card's place ("No code found"). */
export function NoticeCard({ text }: { text: string }) {
  return (
    <CardShell>
      <Text style={[styles.secondary, { fontSize: 15, textAlign: 'center' }]}>{text}</Text>
    </CardShell>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: c.card,
    borderRadius: radii.resultSheet,
    padding: 16,
    boxShadow: '0 18px 50px rgba(0,0,0,0.45)',
  },
  multi: { paddingTop: 10, paddingHorizontal: 10, paddingBottom: 12, gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: c.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 17, fontWeight: '600', color: c.text },
  secondary: { fontSize: 13, color: c.secondaryText },
  actions: { flexDirection: 'row', gap: 8 },
  pill: {
    height: 46,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
  },
  pillText: { fontSize: 15, fontWeight: '600' },
  savedPill: { flex: 1, backgroundColor: c.controlFill },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2, minHeight: 18 },
  footerText: { fontSize: 12, color: c.secondaryText },
  footerLink: { fontSize: 12, fontWeight: '600', color: c.accent },
  dot: { fontSize: 12, color: '#C7C7CC' },
  input: {
    height: 36,
    borderRadius: 10,
    backgroundColor: c.controlFill,
    paddingHorizontal: 12,
    fontSize: 15,
    color: c.text,
  },
  list: { maxHeight: 3 * 62 },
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
  numberText: { fontSize: 13, fontWeight: '700' },
  trayHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  trayList: { maxHeight: 4 * 38 },
  trayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
  trayText: { flex: 1, minWidth: 0, fontSize: 15, color: c.text },
  trayFormat: { fontSize: 12, color: c.secondaryText },
  count: {
    backgroundColor: c.controlFill,
    borderRadius: radii.capsule,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countText: { fontSize: 12, fontWeight: '600', color: c.secondaryText },
});
