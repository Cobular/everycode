import { useMemo, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import {
  formatName,
  storedRenderInput,
  type Code,
  type RenderInput,
  type RenderOptions,
  type RenderResult,
} from '@/core';

import { renderCached } from './cache';
import { codeBox, type CodeBox } from './layout';

/** Props shared by both platforms' CodeImage. */
export interface CodeImageProps {
  /** Registry format id ("qr", "ean13", …). */
  format: string;
  /** The payload as the editor holds it (GS1 as "(01)…"); see `storedRenderInput` for codes. */
  text: string;
  /** Raw bytes for binary payloads. */
  bytes?: Uint8Array | null;
  /** Error correction, size, colours, quiet zone. Codes are always drawn dark on light. */
  options?: RenderOptions | null;
  /** Tile width. Alone, the tile takes the symbol's aspect ratio (1D codes fill the width). */
  width?: number;
  /** Tile height. With `width`, the symbol is contained and centred in the tile. */
  height?: number;
  /** White space inside the tile on every side. */
  padding?: number;
  /** Shown inside the tile when the payload cannot be drawn (default: an empty tile). */
  fallback?: ReactNode;
  /** Called with the render result, e.g. for the Editor's pills or an error line. */
  onRender?: (result: RenderResult) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export type StoredCodeImageProps = Omit<CodeImageProps, 'format' | 'text' | 'bytes' | 'options'> & {
  code: Pick<Code, 'kind' | 'format' | 'text' | 'bytes' | 'contentType' | 'renderOptions'>;
  /** Overrides the code's own render options (e.g. no quiet zone in a thumbnail). */
  options?: RenderOptions | null;
};

/** The render input for StoredCodeImage. */
export function useStoredRenderInput(
  code: StoredCodeImageProps['code'],
  options?: RenderOptions | null
): RenderInput {
  const optionsKey = JSON.stringify(options ?? null);
  return useMemo(
    () => storedRenderInput(code, options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      code.kind,
      code.format,
      code.text,
      code.bytes,
      code.contentType,
      code.renderOptions,
      optionsKey,
    ]
  );
}

/** Renders (memoised and cached) and sizes a code for CodeImage. */
export function useCodeRender(props: CodeImageProps): {
  result: RenderResult;
  box: CodeBox;
  label: string;
} {
  const { format, text, bytes, options, width, height, padding = 0 } = props;
  const optionsKey = JSON.stringify(options ?? null);
  const result = useMemo(
    () => renderCached({ format, text, bytes, options }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [format, text, bytes, optionsKey]
  );
  const iw = result.ok ? result.width : 1;
  const ih = result.ok ? result.height : 1;
  const box = useMemo(
    () => codeBox(iw, ih, width, height, padding),
    [iw, ih, width, height, padding]
  );
  return { result, box, label: props.accessibilityLabel ?? formatName(format) };
}
