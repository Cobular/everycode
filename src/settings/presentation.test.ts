import { settingsPresentation } from './presentation';

it('never puts Settings in a bottom sheet on Android, where its Compose list would not scroll', () => {
  expect(settingsPresentation('android')).not.toHaveProperty('presentation');
});

it('keeps the page sheet on iOS and the form sheet on web', () => {
  expect(settingsPresentation('ios').presentation).toBe('modal');
  expect(settingsPresentation('web').presentation).toBe('formSheet');
});
