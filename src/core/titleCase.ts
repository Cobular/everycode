/**
 * Title-style capitalisation for Apple platforms (DESIGN.md, "Copy"): section headers read
 * "Scan History", not "SCAN HISTORY" or "Scan history". Copy is written in sentence case and
 * converted here, so Android keeps Material's sentence case from the same strings.
 *
 * Rules (Apple Style Guide): capitalise every word except articles, coordinating conjunctions
 * and prepositions of four letters or fewer, unless the word is first or last. Words that
 * already have a capital or a digit (GS1, URL, Wi-Fi, ×3) are left alone.
 */
const MINOR = new Set([
  'a',
  'an',
  'the',
  'and',
  'but',
  'for',
  'nor',
  'or',
  'so',
  'yet',
  'as',
  'at',
  'by',
  'in',
  'of',
  'off',
  'on',
  'out',
  'per',
  'to',
  'up',
  'via',
  'vs',
  'from',
  'into',
  'like',
  'near',
  'onto',
  'over',
  'past',
  'than',
  'upon',
  'with',
]);

function capitalise(word: string): string {
  // Hyphenated words capitalise each part ("time-lapse" → "Time-Lapse").
  return word
    .split('-')
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join('-');
}

export function titleCase(text: string): string {
  const tokens = text.split(/(\s+)/);
  const wordIndexes = tokens
    .map((t, i) => (/^[a-z]/.test(t) || /[A-Za-z0-9]/.test(t) ? i : -1))
    .filter((i) => i >= 0);
  const first = wordIndexes[0];
  const last = wordIndexes[wordIndexes.length - 1];
  return tokens
    .map((token, i) => {
      // Only plain lowercase words change.
      if (!/^[a-z][a-z'-]*$/.test(token)) return token;
      if (i !== first && i !== last && MINOR.has(token)) return token;
      return capitalise(token);
    })
    .join('');
}
