// Text the reader can select part of. Android and web already allow a range with a plain
// selectable Text, so this is that.
import { Text, type StyleProp, type TextStyle } from 'react-native';

export function SelectableText({
  style,
  children,
}: {
  style?: StyleProp<TextStyle>;
  children: React.ReactNode;
}) {
  return (
    <Text selectable style={style}>
      {children}
    </Text>
  );
}
