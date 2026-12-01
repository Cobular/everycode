// A short-lived capsule near the bottom of the screen ("Copied"), for confirmations that
// need no dialog.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from './theme';

export function useNotice(duration = 1600): {
  notice: string | null;
  show(message: string): void;
} {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  const show = (message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice(message);
    timer.current = setTimeout(() => setNotice(null), duration);
  };
  return { notice, show };
}

export function NoticeView({ notice, bottom = 40 }: { notice: string | null; bottom?: number }) {
  const { scheme } = useTheme();
  if (!notice) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom }]}>
      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.capsule,
          { backgroundColor: scheme === 'dark' ? 'rgba(72,72,74,0.95)' : 'rgba(28,28,30,0.92)' },
        ]}
      >
        <Text style={styles.text}>{notice}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  capsule: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  text: { ...font('subheadline', 'emphasized'), color: '#FFFFFF' },
});
