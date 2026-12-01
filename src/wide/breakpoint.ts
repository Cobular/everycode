// The wide layout's breakpoint (DESIGN.md, "Layout and navigation"): three panes on iPad
// landscape and in browsers 1024 px and wider; narrower windows use the phone layout.

/** The narrowest window, in points or CSS pixels, that gets the three-pane layout. */
export const WIDE_MIN_WIDTH = 1024;

export interface WindowSize {
  width: number;
  height: number;
}

/**
 * True when a window gets the wide layout. Browsers go by width alone. On iPad (and other
 * native tablets) the window must also be landscape, so a 13-inch iPad held upright (1032
 * points wide) keeps the phone layout.
 */
export function isWideWindow({ width, height }: WindowSize, platform: string): boolean {
  if (width < WIDE_MIN_WIDTH) return false;
  return platform === 'web' || width >= height;
}
