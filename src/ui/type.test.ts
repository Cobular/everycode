import { baseSize, emphasisWeight, textStyle } from './type';

describe('type scales', () => {
  it("uses Apple's text styles on iOS and web", () => {
    expect(baseSize('body', 'apple')).toBe(17);
    expect(baseSize('footnote', 'apple')).toBe(13);
    expect(baseSize('largeTitle', 'apple')).toBe(34);
    expect(textStyle('headline', 'apple')).toMatchObject({ fontSize: 17, fontWeight: '600' });
  });

  it('uses the Material 3 type scale on Android', () => {
    // Body Large, Body Small, Headline Large, Title Medium
    expect(baseSize('body', 'material')).toBe(16);
    expect(baseSize('footnote', 'material')).toBe(12);
    expect(baseSize('largeTitle', 'material')).toBe(32);
    expect(textStyle('headline', 'material')).toMatchObject({
      fontSize: 16,
      lineHeight: 24,
      fontWeight: '500',
      letterSpacing: 0.15,
    });
  });

  it('emphasises with semibold on Apple platforms and medium on Android', () => {
    expect(emphasisWeight('apple')).toBe('600');
    expect(emphasisWeight('material')).toBe('500');
    expect(textStyle('body', 'apple', 'emphasized').fontWeight).toBe('600');
    expect(textStyle('title1', 'apple', 'bold').fontWeight).toBe('700');
  });

  it('leaves tracking to iOS, which tracks SF Pro itself', () => {
    expect(textStyle('body', 'apple', 'regular', false).letterSpacing).toBeUndefined();
    expect(textStyle('body', 'apple', 'regular', true).letterSpacing).toBe(-0.43);
  });
});
