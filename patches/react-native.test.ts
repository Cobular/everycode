// bun skips a patch without a word when the package's version has moved on, and a patch to
// React Native's C++ does nothing while iOS uses the prebuilt framework. Either would bring back
// the iOS 27 freeze (docs/pipelines.md, "React Native from source on iOS").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

it('measures text without holding the text cache lock', () => {
  const header = read('node_modules/react-native/ReactCommon/react/utils/SimpleThreadSafeCache.h');
  const body = header.slice(header.indexOf('auto getMapIterator('));
  const lookup = body.slice(0, body.indexOf('generator();'));
  // The lookup's lock is in a block of its own, which has closed before the generator runs.
  const open = lookup.slice(lookup.indexOf('std::lock_guard'));
  const depth = (open.match(/}/g) ?? []).length - (open.match(/{/g) ?? []).length;
  expect(open).toContain('std::lock_guard');
  expect(depth).toBeGreaterThan(0);
});

it('builds React Native from source on iOS, so the patch is compiled in', () => {
  const { plugins } = JSON.parse(read('app.json')).expo as { plugins: unknown[] };
  const entry = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties');
  expect(entry).toEqual([
    'expo-build-properties',
    { ios: expect.objectContaining({ buildReactNativeFromSource: true }) },
  ]);
});
