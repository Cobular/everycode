// Text the reader can select part of. On iOS a selectable Text only offers "Copy" for the
// whole block, so this is a read-only text view: it takes a range selection with handles, and
// nested Text children keep their styling.
import { StyleSheet, TextInput, type StyleProp, type TextStyle } from 'react-native';

export function SelectableText({
  style,
  children,
}: {
  style?: StyleProp<TextStyle>;
  children: React.ReactNode;
}) {
  return (
    <TextInput
      editable={false}
      multiline
      scrollEnabled={false}
      dataDetectorTypes="none"
      style={[styles.reset, style]}
    >
      {children}
    </TextInput>
  );
}

const styles = StyleSheet.create({
  reset: { padding: 0, paddingTop: 0, paddingBottom: 0, margin: 0 },
});
