import {
  accent,
  darkColors,
  glow,
  lightColors,
  mixTowardWhite,
  resolveScheme,
  withAlpha,
} from './theme';

describe('theme', () => {
  it('derives glow as the accent mixed 38% toward white', () => {
    expect(glow).toBe('#7E99F2');
  });

  it('mixes toward white', () => {
    expect(mixTowardWhite('#000000', 0)).toBe('#000000');
    expect(mixTowardWhite('#000000', 1)).toBe('#FFFFFF');
  });

  it('keeps the plain accent for fills and uses glow for dark accent text', () => {
    expect(lightColors.accent).toBe(accent);
    expect(darkColors.accent).toBe(accent);
    expect(lightColors.accentText).toBe(accent);
    expect(darkColors.accentText).toBe(glow);
    expect(lightColors.accentTint).toBe(withAlpha(accent, 0.12));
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
