// Recent, in the split view (DESIGN.md, "Scan" › Split view): the codes used last, without the
// ones already shown above them. Hidden while the library is locked.
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { type Code, codeSecondaryLine, displayName, rowTimeLabel } from '@/core';
import { rememberCodes } from '@/data/codeMemory';
import { useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { useLibraryLock } from '@/lock/LibraryLock';
import { GroupedSection } from '@/ui/grouped';
import { spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

import { CODE_ROW_INSET, CodeRow } from './CodeRow';

const LIMIT = 12;

export function RecentCodes({
  shown,
  alone,
  onOpen,
}: {
  /** Identities of the codes shown above, left out here. */
  shown: readonly string[];
  /** Nothing is shown above: Recent is the results side's own title. */
  alone: boolean;
  onOpen(id: string): void;
}) {
  const { colors } = useTheme();
  const store = useCodeStore();
  const revision = useLibraryRevision();
  const { locked } = useLibraryLock();
  const [loaded, setLoaded] = useState<{ codes: Code[]; now: Date } | null>(null);
  const limit = LIMIT + shown.length;

  useEffect(() => {
    if (!store || locked) return;
    let cancelled = false;
    store
      .listCodes({ sort: 'recent', limit })
      .then(({ codes }) => {
        if (cancelled) return;
        // Detail opens a code from here in its first frame.
        rememberCodes(codes);
        setLoaded({ codes, now: new Date() });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store, revision, locked, limit]);

  if (locked || !loaded) return null;
  const codes = loaded.codes.filter((c) => !shown.includes(c.identity)).slice(0, LIMIT);
  if (codes.length === 0) {
    return alone ? (
      <Txt color={colors.secondaryText} style={styles.empty}>
        No codes yet
      </Txt>
    ) : null;
  }
  return (
    <>
      {alone ? (
        <Txt accessibilityRole="header" variant="title2" emphasis="bold" style={styles.title}>
          Recent
        </Txt>
      ) : null}
      <GroupedSection title={alone ? undefined : 'Recent'} separatorInset={CODE_ROW_INSET}>
        {codes.map((code) => (
          <CodeRow
            key={code.id}
            code={code}
            name={displayName(code)}
            secondary={codeSecondaryLine(code)}
            trailing={rowTimeLabel(code.lastUsedAt, loaded.now)}
            onPress={() => onOpen(code.id)}
          />
        ))}
      </GroupedSection>
    </>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: spacing.sectionHeaderInset },
  empty: { textAlign: 'center', marginTop: 40 },
});
