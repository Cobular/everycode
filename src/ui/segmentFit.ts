// Whether labels fit Material's segmented buttons, which are all as wide as each other. A label
// that doesn't fit wraps in its own segment only, or costs the selected one its check mark.

/** Material's Label large (14), by eye from Roboto: capitals and digits are the wide ones. */
const WIDE = 8.6;
const NARROW = 6.9;
/** 12 of padding at each end, and the selected segment's check mark. */
const AROUND = 24 + 26;

export function segmentsFit(labels: readonly string[], width: number, fontScale: number): boolean {
  const segment = width / labels.length;
  return labels.every((label) => {
    const text = [...label].reduce((w, c) => w + (/[A-Z0-9&]/.test(c) ? WIDE : NARROW), 0);
    return text * fontScale + AROUND <= segment;
  });
}
