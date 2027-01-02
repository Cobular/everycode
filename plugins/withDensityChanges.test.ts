// eslint-disable-next-line @typescript-eslint/no-require-imports
const { handleDensity } = require('./withDensityChanges') as {
  handleDensity: (changes?: string) => string;
};

// What Expo's template has.
const TEMPLATE =
  'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths';

it('adds density to what the template handles, once', () => {
  expect(handleDensity(TEMPLATE)).toBe(`${TEMPLATE}|density`);
  expect(handleDensity(handleDensity(TEMPLATE))).toBe(`${TEMPLATE}|density`);
});

it('starts the list where there is none', () => {
  expect(handleDensity(undefined)).toBe('density');
});
