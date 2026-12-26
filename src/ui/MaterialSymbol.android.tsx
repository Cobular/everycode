// A Material Symbol at a fixed size. expo-symbols' SymbolView draws the same font, but its glyph
// grows with the system's text size while its box does not, so large text cut every icon off.
// The font draws an icon for its name (a ligature).
import { isLoaded, loadAsync } from 'expo-font';
import regular from 'expo-symbols/androidWeights/regular';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import type { MaterialSymbolProps } from './MaterialSymbol';

export function MaterialSymbol({ name, size, color }: MaterialSymbolProps) {
  const [ready, setReady] = useState(() => isLoaded(regular.name));
  useEffect(() => {
    if (ready) return;
    let gone = false;
    loadAsync({ [regular.name]: regular.font }).then(
      () => !gone && setReady(true),
      () => {}
    );
    return () => {
      gone = true;
    };
  }, [ready]);
  if (!ready) return null;
  return (
    <Text
      aria-hidden
      allowFontScaling={false}
      numberOfLines={1}
      style={{
        fontFamily: regular.name,
        fontSize: size,
        lineHeight: size,
        width: size,
        letterSpacing: 0,
        color,
      }}
    >
      {name}
    </Text>
  );
}
