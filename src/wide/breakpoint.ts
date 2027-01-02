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

/** Every ordinary iPhone is taller than this for its width; iPads and both of an iPhone Duo's
 * screens are squarer. */
const PAGE_MAX_RATIO = 1.6;

/**
 * True when the Editor opens as a page of its own instead of a sheet on iOS (DESIGN.md, "Editor"):
 * on an iPad and an iPhone Duo, whichever way they are held or folded. It goes by the device's
 * screen, not the window: a screen must not turn from a sheet into a page while it is open, or
 * iOS can drop it with its unsaved changes. Elsewhere the Editor fills the screen anyway.
 */
export function opensEditorAsPage(screen: WindowSize, platform: string): boolean {
  const { width, height } = screen;
  return platform === 'ios' && Math.max(width, height) / Math.min(width, height) < PAGE_MAX_RATIO;
}

/**
 * The smallest windows, in points, whose halves each have room for the camera or its results, and
 * the least width for their height. Android's foldables open nearly square, often a little taller
 * than wide, so there "landscape" is not enough: a Pixel Pro Fold is 852 by 883.
 */
const SPLIT_MIN_HEIGHT = 600;
const SPLIT = {
  ios: { minWidth: 840, minRatio: 1 },
  android: { minWidth: 720, minRatio: 0.85 },
};

/**
 * True when the phone layout has room for two halves, as Scan (DESIGN.md, "Scan" › Split view) and
 * the Editor use them: an unfolded phone that is not held upright. An ordinary phone on its side is
 * too short, and the wide layout has a split of its own.
 */
export function isSplitWindow(size: WindowSize, platform: string): boolean {
  const { width, height } = size;
  if (platform === 'web' || isWideWindow(size, platform)) return false;
  const { minWidth, minRatio } = platform === 'android' ? SPLIT.android : SPLIT.ios;
  return width >= minWidth && height >= SPLIT_MIN_HEIGHT && width / height >= minRatio;
}
