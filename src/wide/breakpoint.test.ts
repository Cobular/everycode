import { isSplitWindow, isWideWindow, opensEditorAsPage, WIDE_MIN_WIDTH } from './breakpoint';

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

describe('isSplitWindow', () => {
  it('splits an unfolded phone in landscape', () => {
    // iPhone Duo, open and closed.
    expect(isSplitWindow({ width: 951, height: 669 }, 'ios')).toBe(true);
    expect(isSplitWindow({ width: 466, height: 678 }, 'ios')).toBe(false);
    // Open, and held upright.
    expect(isSplitWindow({ width: 669, height: 951 }, 'ios')).toBe(false);
    // Pixel Fold, open.
    expect(isSplitWindow({ width: 841, height: 701 }, 'android')).toBe(true);
  });

  it('splits an Android foldable that opens nearly square', () => {
    // Pixel 9 and 10 Pro Fold, as they are held, and on their side.
    expect(isSplitWindow({ width: 852, height: 883 }, 'android')).toBe(true);
    expect(isSplitWindow({ width: 883, height: 852 }, 'android')).toBe(true);
    // The SDK's 8-inch foldable, and its 7.6-inch one on its side.
    expect(isSplitWindow({ width: 838, height: 945 }, 'android')).toBe(true);
    expect(isSplitWindow({ width: 841, height: 674 }, 'android')).toBe(true);
  });

  it('stacks an Android foldable held upright, folded, or a tablet held upright', () => {
    expect(isSplitWindow({ width: 701, height: 841 }, 'android')).toBe(false);
    expect(isSplitWindow({ width: 674, height: 841 }, 'android')).toBe(false);
    expect(isSplitWindow({ width: 411, height: 797 }, 'android')).toBe(false);
    expect(isSplitWindow({ width: 800, height: 1280 }, 'android')).toBe(false);
    expect(isSplitWindow({ width: 768, height: 1024 }, 'android')).toBe(false);
  });

  it('leaves ordinary phones on the sheet, even in landscape', () => {
    expect(isSplitWindow({ width: 956, height: 440 }, 'ios')).toBe(false);
    expect(isSplitWindow({ width: 915, height: 412 }, 'android')).toBe(false);
  });

  it('leaves the wide layout and browsers to their own layouts', () => {
    expect(isSplitWindow({ width: 1376, height: 1032 }, 'ios')).toBe(false);
    expect(isSplitWindow({ width: 1133, height: 744 }, 'ios')).toBe(false);
    expect(isSplitWindow({ width: 951, height: 669 }, 'web')).toBe(false);
    // Split View at two thirds of a 13-inch iPad in landscape.
    expect(isSplitWindow({ width: 981, height: 1032 }, 'ios')).toBe(false);
  });
});

describe('opensEditorAsPage', () => {
  it('is the same for an iPhone Duo folded, open, upright and on its side', () => {
    expect(opensEditorAsPage({ width: 466, height: 678 }, 'ios')).toBe(true);
    expect(opensEditorAsPage({ width: 678, height: 466 }, 'ios')).toBe(true);
    expect(opensEditorAsPage({ width: 951, height: 669 }, 'ios')).toBe(true);
    expect(opensEditorAsPage({ width: 669, height: 951 }, 'ios')).toBe(true);
  });

  it('is true for every iPad, from the mini to the 13-inch', () => {
    expect(opensEditorAsPage({ width: 744, height: 1133 }, 'ios')).toBe(true);
    expect(opensEditorAsPage({ width: 834, height: 1194 }, 'ios')).toBe(true);
    expect(opensEditorAsPage({ width: 1376, height: 1032 }, 'ios')).toBe(true);
  });

  it('leaves the sheet on an ordinary iPhone, the SE included', () => {
    expect(opensEditorAsPage({ width: 402, height: 874 }, 'ios')).toBe(false);
    expect(opensEditorAsPage({ width: 956, height: 440 }, 'ios')).toBe(false);
    expect(opensEditorAsPage({ width: 375, height: 667 }, 'ios')).toBe(false);
  });

  it('has nothing to change where the Editor fills the screen already', () => {
    expect(opensEditorAsPage({ width: 841, height: 701 }, 'android')).toBe(false);
    expect(opensEditorAsPage({ width: 1280, height: 800 }, 'web')).toBe(false);
  });
});
