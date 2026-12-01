import { StyleSheet, Text, View } from 'react-native';

import { spacing, typography, useTheme } from './theme';

/** A titled empty screen, standing in until the real screens land (build plan, Phase 5). */
export function PlaceholderScreen({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Text accessibilityRole="header" style={[typography.largeTitle, { color: colors.text }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.screenMargin,
  },
});
