import { statusBarScreen } from './statusBarScreen';

const tabs = (index: number) => ({
  name: '(tabs)',
  state: { index, routes: [{ name: 'index' }, { name: 'library' }, { name: 'create' }] },
});
const open = (...routes: { name: string }[]) => ({
  routes: [{ name: '__root', state: { routes } }],
});
const editor = { name: 'editor' };
const code = { name: 'code/[id]' };
const show = { name: 'show/[id]' };

it('is the open tab, or the screen pushed over it', () => {
  expect(statusBarScreen(open(tabs(0)), 'ios')).toBe('index');
  expect(statusBarScreen(open(tabs(1)), 'android')).toBe('library');
  expect(statusBarScreen(open(tabs(0), code), 'ios')).toBe('code/[id]');
});

it('is the screen under a sheet on iOS', () => {
  expect(statusBarScreen(open(tabs(0), { name: 'settings' }), 'ios')).toBe('index');
  expect(statusBarScreen(open(tabs(1), editor), 'ios')).toBe('library');
  expect(statusBarScreen(open(tabs(0), code, editor), 'ios')).toBe('code/[id]');
  // A screen opened from a sheet is a sheet too.
  expect(statusBarScreen(open(tabs(1), editor, code), 'ios')).toBe('library');
});

it('is Show code over everything', () => {
  expect(statusBarScreen(open(tabs(0), show), 'ios')).toBe('show/[id]');
  expect(statusBarScreen(open(tabs(0), editor, code, show), 'ios')).toBe('show/[id]');
});

it('is the Editor itself on Android, where it fills the screen', () => {
  expect(statusBarScreen(open(tabs(0), editor), 'android')).toBe('editor');
});

it('is not known before the first navigation', () => {
  expect(statusBarScreen(undefined, 'ios')).toBeNull();
  expect(statusBarScreen(open({ name: '(tabs)' }), 'ios')).toBeNull();
});
