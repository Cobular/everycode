import { isWideWindow, WIDE_MIN_WIDTH } from './breakpoint';

describe('isWideWindow', () => {
  it('starts at 1024 wide in a browser, whatever the height', () => {
    expect(WIDE_MIN_WIDTH).toBe(1024);
    expect(isWideWindow({ width: 1280, height: 900 }, 'web')).toBe(true);
    expect(isWideWindow({ width: 1024, height: 768 }, 'web')).toBe(true);
    expect(isWideWindow({ width: 1023, height: 768 }, 'web')).toBe(false);
    expect(isWideWindow({ width: 800, height: 900 }, 'web')).toBe(false);
    // A tall browser window is still wide once it reaches 1024.
    expect(isWideWindow({ width: 1100, height: 1400 }, 'web')).toBe(true);
  });

  it('is wide on iPad only in landscape', () => {
    // 11-inch iPad Pro: 834 × 1194 points.
    expect(isWideWindow({ width: 1194, height: 834 }, 'ios')).toBe(true);
    expect(isWideWindow({ width: 834, height: 1194 }, 'ios')).toBe(false);
    // 13-inch iPad Pro upright is 1032 points wide but still portrait.
    expect(isWideWindow({ width: 1032, height: 1376 }, 'ios')).toBe(false);
    expect(isWideWindow({ width: 1376, height: 1032 }, 'ios')).toBe(true);
    // iPad mini landscape (1133 × 744) and 10.2-inch iPad landscape (1080 × 810).
    expect(isWideWindow({ width: 1133, height: 744 }, 'ios')).toBe(true);
    expect(isWideWindow({ width: 1080, height: 810 }, 'ios')).toBe(true);
    // Split View at two thirds of a 13-inch iPad in landscape.
    expect(isWideWindow({ width: 981, height: 1032 }, 'ios')).toBe(false);
  });

  it('keeps phones on the phone layout, even in landscape', () => {
    expect(isWideWindow({ width: 956, height: 440 }, 'ios')).toBe(false);
    expect(isWideWindow({ width: 915, height: 412 }, 'android')).toBe(false);
  });
});
