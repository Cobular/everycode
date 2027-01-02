// The split view's results (DESIGN.md, "Scan" › Split view): what the sheet's cards show, with
// room for more. They take the same props as the cards (ResultCard), so Scan picks one or the
// other, and they sit on ResultsPane, in the theme's colours.
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FieldRow } from '@/detail/FieldRow';
import { TextSection } from '@/detail/RawSections';
import { Button } from '@/ui/Button';
import { GroupedSection, NavRow } from '@/ui/grouped';
import { Icon, iconForType } from '@/ui/Icon';
import { radii, spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

import { CODE_ROW_INSET, CodeRow } from './CodeRow';
import {
  actionFlex,
  batchTitle,
  type BatchTrayProps,
  MultiActions,
  type MultiCardProps,
  NumberedRow,
  PillButton,
  SavedLine,
  type SingleCardProps,
} from './ResultCard';

/** Fields an unfolded phone shows, which keeps Recent in view; Details has the rest. */
const BRIEF_FIELDS = 3;

function Title({ text }: { text: string }) {
  return (
    <Txt accessibilityRole="header" variant="title2" emphasis="bold" style={styles.title}>
      {text}
    </Txt>
  );
}

export function SingleResult({
  code,
  label,
  actions,
  saved,
  notice,
  full,
  onAction,
  onDetails,
  onSave,
  onRename,
}: SingleCardProps & {
  /** The wide layout: every field, and the text. */
  full: boolean;
}) {
  const { colors } = useTheme();
  const [revealed, setRevealed] = useState(false);
  const { fields, spans } = code.parsed;
  const secrets = fields.some((f) => f.secret);
  return (
    <>
      <View style={styles.header}>
        <Icon name={iconForType(code.parsedType)} size={30} color={colors.accentText} weight={2} />
        <View style={styles.titles}>
          <Txt accessibilityRole="header" variant="title2" emphasis="bold" numberOfLines={2}>
            {label || code.name}
          </Txt>
          <Txt variant="footnote" color={colors.secondaryText} numberOfLines={1}>
            {code.secondary}
          </Txt>
        </View>
      </View>

      <View style={[styles.actions, styles.buttons]}>
        {actions
          .filter((a) => a.id !== 'details')
          .map((a, i) => (
            <PillButton
              key={a.id}
              label={a.label}
              filled={i === 0}
              flex={actionFlex(a)}
              onPress={() => onAction(a)}
            />
          ))}
      </View>

      <GroupedSection>
        {(full ? fields : fields.slice(0, BRIEF_FIELDS)).map((f) => (
          <FieldRow
            key={f.key}
            field={f}
            revealed={revealed}
            onReveal={() => setRevealed((r) => !r)}
          />
        ))}
        <NavRow label="Details" onPress={onDetails} />
      </GroupedSection>

      <View style={styles.saved}>
        <SavedLine
          name={code.name}
          label={label}
          saved={saved}
          notice={notice}
          onSave={onSave}
          onRename={onRename}
        />
      </View>

      {full ? (
        <TextSection text={code.result.text} spans={spans} revealed={revealed || !secrets} />
      ) : null}
    </>
  );
}

export function MultiResult({
  codes,
  selected,
  savedAll,
  onSelect,
  onOpen,
  onSaveAll,
}: MultiCardProps) {
  const { colors } = useTheme();
  return (
    <>
      <Title text={`${codes.length} codes in view`} />
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {codes.map((code, i) => (
          <NumberedRow
            key={code.key}
            code={code}
            number={i + 1}
            selected={i === selected}
            onPress={() => onSelect(i)}
          />
        ))}
      </View>
      <View style={styles.actions}>
        <MultiActions
          count={codes.length}
          selected={selected}
          savedAll={savedAll}
          onOpen={onOpen}
          onSaveAll={onSaveAll}
        />
      </View>
    </>
  );
}

export function BatchResult({ entries, onDone }: BatchTrayProps) {
  return (
    <>
      <View style={styles.batchHeader}>
        <Title text={batchTitle(entries.length)} />
        <Button label="Done" variant="plain" onPress={onDone} />
      </View>
      <GroupedSection separatorInset={CODE_ROW_INSET}>
        {entries.map(({ code, count }) => (
          <CodeRow
            key={code.key}
            code={{
              kind: 'scanned',
              format: code.format,
              text: code.result.text,
              bytes: code.result.bytes,
              contentType: code.contentType,
              renderOptions: null,
            }}
            name={code.name}
            secondary={code.secondary}
            trailing={`×${count}`}
            trailingLabel={count === 1 ? 'Scanned once' : `Scanned ${count} times`}
          />
        ))}
      </GroupedSection>
    </>
  );
}

/** "No code found". */
export function NoticeResult({ text }: { text: string }) {
  return <Title text={text} />;
}

/** While a photo is being read. */
export function ReadingResult() {
  const { colors } = useTheme();
  return <ActivityIndicator color={colors.secondaryText} style={styles.reading} />;
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: spacing.sectionHeaderInset },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.screenMargin + 4,
  },
  titles: { flex: 1, minWidth: 0 },
  actions: { marginHorizontal: spacing.screenMargin, marginTop: 14 },
  buttons: { flexDirection: 'row', gap: 8 },
  card: {
    marginTop: 14,
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    padding: 6,
    gap: 4,
  },
  saved: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 12 },
  batchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: spacing.screenMargin,
    marginBottom: -6,
  },
  // As tall as the title that takes its place.
  reading: { height: 28 },
});
