import { execFileSync } from 'node:child_process';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { tidySharedIntents } = require('./withSharedIntents') as {
  tidySharedIntents(source: string): string;
};

/** The MainActivity.kt that `expo prebuild` starts from. */
const template = execFileSync('tar', [
  '-xzOf',
  require.resolve('expo/template.tgz'),
  'package/android/app/src/main/java/com/helloworld/MainActivity.kt',
]).toString();

it('tidies the intent before anything reads it, once', () => {
  const activity = tidySharedIntents(template);
  expect(activity).toMatch(/^import android\.content\.Intent$/m);
  expect(activity.indexOf('intent = freshIntent(it')).toBeGreaterThan(0);
  expect(activity.indexOf('intent = freshIntent(it')).toBeLessThan(
    activity.indexOf('super.onCreate(null)')
  );
  expect(activity.match(/super\.onNewIntent\(readableShare\(intent\)\)/g)).toHaveLength(1);
  expect(activity).toMatch(
    /^import expo\.modules\.sharing\.SharingReactActivityLifecycleListener$/m
  );
  // What arrives before JavaScript runs is there for it to start with.
  expect(activity).toMatch(
    /super\.onNewIntent\([^]*setIntent\(Intent\(intent\)\)\s+SharingReactActivityLifecycleListener\(this\)\.onCreate/
  );
  expect(activity.match(/{/g)?.length).toBe(activity.match(/}/g)?.length);
  expect(tidySharedIntents(activity)).toBe(activity);
});

it('fails the prebuild when the template changes, instead of dropping shares', () => {
  expect(() => tidySharedIntents('class MainActivity')).toThrow('withSharedIntents');
});
