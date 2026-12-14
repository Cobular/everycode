/**
 * A code drawn on its white tile (iOS and Android): bwip-js SVG through react-native-svg.
 * The web build uses CodeImage.web.tsx, which draws the same SVG inline.
 */
import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { type JsxAST, parse, SvgAst } from 'react-native-svg';

import type { RenderResult } from '@/core';

import { useTheme } from '@/ui/theme';

import {
  useCodeRender,
  useStoredRenderInput,
  type CodeImageProps,
  type StoredCodeImageProps,
} from './useCodeRender';

// Parsing the SVG text is the slow part of mounting a code, so each drawing is parsed once and
// its tree reused by every tile that shows it.
const parsed = new WeakMap<RenderResult, JsxAST | null>();

function svgTree(result: RenderResult): JsxAST | null {
  if (!result.ok) return null;
  let ast = parsed.get(result);
  if (ast === undefined) {
    ast = parse(result.svg);
    parsed.set(result, ast);
  }
  return ast;
}

export const CodeImage = memo(function CodeImage(props: CodeImageProps) {
  const { colors } = useTheme();
  const { result, box, label } = useCodeRender(props);
  const { onRender } = props;
  useEffect(() => {
    if (result) onRender?.(result);
  }, [onRender, result]);
  const ast = useMemo(() => (result ? svgTree(result) : null), [result]);
  const size = useMemo(
    () => ({ width: box.symbolWidth, height: box.symbolHeight }),
    [box.symbolWidth, box.symbolHeight]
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
      {ast ? (
        <SvgAst ast={ast} override={size} />
      ) : result && !result.ok ? (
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
