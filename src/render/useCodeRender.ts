import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import {
  formatName,
  storedRenderInput,
  type Code,
  type RenderInput,
  type RenderOptions,
  type RenderResult,
} from '@/core';

import { peekDisplay, renderForDisplay, renderLater } from './cache';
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
  /** Redraws a scan: draw the data even where it breaks the format's own rules. */
  scanned?: boolean;
  /** Tile width. Alone, the tile takes the symbol's aspect ratio (1D codes fill the width). */
  width?: number;
  /** Tile height. With `width`, the symbol is contained and centred in the tile. */
  height?: number;
  /** White space inside the tile on every side. */
  padding?: number;
  /**
   * Draw the code after the tile has appeared instead of with it, unless it is already drawn.
   * For thumbnails in lists: the row shows straight away and its code fills in.
   */
  lazy?: boolean;
  /** Shown inside the tile when the payload cannot be drawn (default: an empty tile). */
  fallback?: ReactNode;
  /** Called with the render result, e.g. for the Editor's pills or an error line. */
  onRender?: (result: RenderResult) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export type StoredCodeImageProps = Omit<
  CodeImageProps,
  'format' | 'text' | 'bytes' | 'options' | 'scanned'
> & {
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

/**
 * Renders (memoised and cached) and sizes a code for CodeImage. `result` is null while a lazy
 * tile waits for its drawing.
 */
export function useCodeRender(props: CodeImageProps): {
  result: RenderResult | null;
  box: CodeBox;
  label: string;
} {
  const { format, text, bytes, options, scanned, width, height, padding = 0, lazy = false } = props;
  const optionsKey = JSON.stringify(options ?? null);
  const input = useMemo<RenderInput>(
    () => ({ format, text, bytes, options, scanned }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [format, text, bytes, optionsKey, scanned]
  );
  const [drawn, setDrawn] = useState<{ input: RenderInput; result: RenderResult } | null>(null);
  const ready = useMemo(
    () => (lazy ? (peekDisplay(input) ?? null) : renderForDisplay(input)),
    [input, lazy]
  );
  const result = ready ?? (drawn?.input === input ? drawn.result : null);
  const waiting = result === null;
  useEffect(() => {
    if (!waiting) return;
    return renderLater(input, (r) => setDrawn({ input, result: r }));
  }, [input, waiting]);

  const iw = result?.ok ? result.width : 1;
  const ih = result?.ok ? result.height : 1;
  const box = useMemo(
    () => codeBox(iw, ih, width, height, padding),
    [iw, ih, width, height, padding]
  );
  return { result, box, label: props.accessibilityLabel ?? formatName(format) };
}
