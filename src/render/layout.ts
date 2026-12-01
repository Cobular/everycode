/** Sizing for CodeImage: how big the tile is and how the symbol sits in it. */

export interface CodeBox {
  /** The tile's size. */
  width: number;
  height: number;
  /** The symbol's drawn size inside the tile (aspect ratio kept, centred). */
  symbolWidth: number;
  symbolHeight: number;
}

/**
 * Fits a symbol of intrinsic size `iw`×`ih` into the requested box. With only a width (or a
 * height) the tile takes the symbol's aspect ratio, so a 1D code fills the width it is given;
 * with both, the symbol is contained and centred; with neither, it keeps its intrinsic size.
 * `padding` is white space inside the tile on every side.
 */
export function codeBox(
  iw: number,
  ih: number,
  width?: number,
  height?: number,
  padding = 0
): CodeBox {
  const aspect = iw > 0 && ih > 0 ? iw / ih : 1;
  const inner = (n: number) => Math.max(0, n - 2 * padding);
  let w: number;
  let h: number;
  if (width !== undefined && height !== undefined) {
    w = width;
    h = height;
  } else if (width !== undefined) {
    w = width;
    h = inner(width) / aspect + 2 * padding;
  } else if (height !== undefined) {
    h = height;
    w = inner(height) * aspect + 2 * padding;
  } else {
    w = iw + 2 * padding;
    h = ih + 2 * padding;
  }
  const scale = Math.min(inner(w) / (iw || 1), inner(h) / (ih || 1));
  return { width: w, height: h, symbolWidth: iw * scale, symbolHeight: ih * scale };
}
