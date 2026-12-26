// Hands the images shared into the app to the screen that reads them (/shared), which is a route:
// they are held in memory, not written into its URL.
import type { OpenedImage } from './types';

/** In the name of the app's own copy of what was shared, which it deletes when done with it. */
export const SHARED_COPY = '/everycode-shared-';

let held: readonly OpenedImage[] = [];

export function holdSharedImages(images: readonly OpenedImage[]): void {
  held = images;
}

export function heldSharedImages(): readonly OpenedImage[] {
  return held;
}
