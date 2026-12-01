/**
 * A code drawn on its white tile (iOS and Android): bwip-js SVG through react-native-svg.
 * The web build uses CodeImage.web.tsx, which draws the same SVG inline.
 */
import { memo, useEffect } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '@/ui/theme';

import {
  useCodeRender,
  useStoredRenderInput,
  type CodeImageProps,
  type StoredCodeImageProps,
} from './useCodeRender';

export const CodeImage = memo(function CodeImage(props: CodeImageProps) {
  const { colors } = useTheme();
  const { result, box, label } = useCodeRender(props);
  const { onRender } = props;
  useEffect(() => onRender?.(result), [onRender, result]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        {
          width: box.width,
          height: box.height,
          backgroundColor: colors.codeTile,
          alignItems: 'center',
          justifyContent: 'center',
        },
        props.style,
      ]}
    >
      {result.ok ? (
        <SvgXml xml={result.svg} width={box.symbolWidth} height={box.symbolHeight} />
      ) : (
        (props.fallback ?? null)
      )}
    </View>
  );
});

/** A stored code (Library, Detail, Show code): its own options, or the scan redrawn. */
export const StoredCodeImage = memo(function StoredCodeImage({
  code,
  options,
  ...rest
}: StoredCodeImageProps) {
  const input = useStoredRenderInput(code, options);
  return <CodeImage {...rest} {...input} />;
});
