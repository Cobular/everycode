import { segmentsFit } from './segmentFit';

// The width inside a card on a 411 wide phone, and across the Format picker's screen.
const CARD = 347;
const SCREEN = 379;

describe('segmentsFit', () => {
  it('keeps short labels in segmented buttons', () => {
    expect(segmentsFit(['WPA/2/3', 'WEP', 'None'], CARD, 1)).toBe(true);
    expect(segmentsFit(['L', 'M', 'Q', 'H'], CARD, 2)).toBe(true);
    expect(segmentsFit(['Hex', 'Base64', 'Binary'], CARD, 1)).toBe(true);
  });

  it('does not squeeze a long label, nor a short one in large text', () => {
    expect(segmentsFit(['All', 'Scan & create', 'Create only'], SCREEN, 1)).toBe(false);
    expect(segmentsFit(['WPA/2/3', 'WEP', 'None'], CARD, 2)).toBe(false);
  });
});
