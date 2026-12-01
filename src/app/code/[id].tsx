// Placeholder for Detail (DESIGN.md, "Detail"), so Scan's "Details" and "Open" have somewhere to
// go. The real screen replaces this file.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { codeSecondaryLine, type Code, displayName } from '@/core';
import { useCodeStore, useLibraryRevision } from '@/data/StoreProvider';
import { LibraryLock } from '@/lock/LibraryLock';
import { spacing, typography, useTheme } from '@/ui/theme';

export default function CodeDetailPlaceholder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useCodeStore();
  const revision = useLibraryRevision();
  const { colors } = useTheme();
  const [code, setCode] = useState<Code | null | undefined>(undefined);

  useEffect(() => {
    if (!store || !id) return;
    let cancelled = false;
    store.getCode(id).then((c) => !cancelled && setCode(c ?? null));
    return () => {
      cancelled = true;
    };
  }, [store, id, revision]);

  return (
    <LibraryLock>
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {code ? (
          <>
            <Text
              accessibilityRole="header"
              style={[typography.detailTitle, { color: colors.text }]}
            >
              {displayName(code)}
            </Text>
            <Text style={[typography.secondary, { color: colors.secondaryText }]}>
              {codeSecondaryLine(code)}
            </Text>
          </>
        ) : code === null ? (
          <Text style={[typography.body, { color: colors.secondaryText }]}>Not found</Text>
        ) : null}
      </View>
    </LibraryLock>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.screenMargin, gap: 4 },
});
