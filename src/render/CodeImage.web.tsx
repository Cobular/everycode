/**
 * A code drawn on its white tile (web): the bwip-js SVG inline, as an <img> with a data URL,
 * so it stays vector, scales crisply and can be dragged or saved like any image.
 */
import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';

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
  useEffect(() => {
    if (result) onRender?.(result);
  }, [onRender, result]);
  const src = useMemo(
    () =>
      result?.ok ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}` : null,
    [result]
  );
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
      {src ? (
        <img
          src={src}
          alt=""
          width={box.symbolWidth}
          height={box.symbolHeight}
          style={{ display: 'block', width: box.symbolWidth, height: box.symbolHeight }}
        />
      ) : result ? (
        (props.fallback ?? null)
      ) : null}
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
