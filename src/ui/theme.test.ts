import { accent, accentDark, darkColors, lightColors, resolveScheme, withAlpha } from './theme';

describe('theme', () => {
  it('uses iOS system blue, in its dark variant in dark mode', () => {
    expect(accent).toBe('#007AFF');
    expect(accentDark).toBe('#0A84FF');
    expect(lightColors.accent).toBe(accent);
    expect(lightColors.accentText).toBe(accent);
    expect(darkColors.accent).toBe(accentDark);
    expect(darkColors.accentText).toBe(accentDark);
    expect(lightColors.accentTint).toBe(withAlpha(accent, 0.12));
  });

  it('writes a hex colour at an alpha', () => {
    expect(withAlpha('#007AFF', 0.5)).toBe('rgba(0, 122, 255, 0.5)');
  });

  it('follows the Settings theme, then the system', () => {
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('light');
  });

  it('keeps codes on a white tile in both themes', () => {
    expect(lightColors.codeTile).toBe('#FFFFFF');
    expect(darkColors.codeTile).toBe('#FFFFFF');
  });
});
