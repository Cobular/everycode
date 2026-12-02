/**
 * Text styles (DESIGN.md, "Visual system" › Type): one set of semantic styles that map to each
 * platform's own scale. iOS and web use Apple's text styles; Android uses the Material 3 type
 * scale. Pure data, so it can be tested without rendering.
 */
import type { TextStyle } from 'react-native';

export type TextStyleName =
  | 'largeTitle'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subheadline'
  | 'footnote'
  | 'caption1'
  | 'caption2';

/** How much weight a piece of text carries. Emphasis is used sparingly. */
export type Emphasis = 'regular' | 'emphasized' | 'bold';

export type TypePlatform = 'apple' | 'material';

interface Spec {
  fontSize: number;
  lineHeight: number;
  fontWeight: TextStyle['fontWeight'];
  /** Points. Only applied where the system doesn't track the font itself (see `textStyle`). */
  letterSpacing: number;
}

/**
 * Apple's text styles at the default ("Large") text size, with Apple's tracking for SF Pro.
 * https://developer.apple.com/design/human-interface-guidelines/typography
 */
const APPLE: Record<TextStyleName, Spec> = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '400', letterSpacing: 0.4 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '400', letterSpacing: 0.38 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '400', letterSpacing: -0.26 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '400', letterSpacing: -0.45 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.43 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.43 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.31 },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.23 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '400', letterSpacing: 0.06 },
};

/**
 * The Material 3 type scale, mapped to the same semantic styles.
 * https://m3.material.io/styles/typography/type-scale-tokens
 */
const MATERIAL: Record<TextStyleName, Spec> = {
  // Headline Large, Medium, Small
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '400', letterSpacing: 0 },
  title1: { fontSize: 28, lineHeight: 36, fontWeight: '400', letterSpacing: 0 },
  title2: { fontSize: 24, lineHeight: 32, fontWeight: '400', letterSpacing: 0 },
  // Title Large, Title Medium
  title3: { fontSize: 22, lineHeight: 28, fontWeight: '400', letterSpacing: 0 },
  headline: { fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 0.15 },
  // Body Large, Body Large, Body Medium, Body Small, Body Small
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0.5 },
  callout: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0.5 },
  subheadline: { fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0.25 },
  footnote: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0.4 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0.4 },
  // Label Small
  caption2: { fontSize: 11, lineHeight: 16, fontWeight: '500', letterSpacing: 0.5 },
};

const EMPHASIS: Record<
  TypePlatform,
  Record<Exclude<Emphasis, 'regular'>, TextStyle['fontWeight']>
> = {
  apple: { emphasized: '600', bold: '700' },
  material: { emphasized: '500', bold: '500' },
};

/** The platform's base size for a style (before the user's text size is applied). */
export function baseSize(name: TextStyleName, platform: TypePlatform): number {
  return (platform === 'apple' ? APPLE : MATERIAL)[name].fontSize;
}

/**
 * The style for a text style on a platform.
 *
 * `trackSelf`: whether to set Apple's tracking ourselves. iOS tracks SF Pro by size on its own,
 * so only web needs it; Material tracking is part of the scale, so Android always gets it.
 */
export function textStyle(
  name: TextStyleName,
  platform: TypePlatform,
  emphasis: Emphasis = 'regular',
  trackSelf = true
): TextStyle {
  const spec = (platform === 'apple' ? APPLE : MATERIAL)[name];
  return {
    fontSize: spec.fontSize,
    lineHeight: spec.lineHeight,
    fontWeight: emphasis === 'regular' ? spec.fontWeight : EMPHASIS[platform][emphasis],
    ...(trackSelf && spec.letterSpacing !== 0 ? { letterSpacing: spec.letterSpacing } : {}),
  };
}

/** The weight that emphasises text on a platform (semibold on iOS, medium on Android). */
export function emphasisWeight(platform: TypePlatform): TextStyle['fontWeight'] {
  return EMPHASIS[platform].emphasized;
}
