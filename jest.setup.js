// Runs before every test suite (jest.config.js `setupFiles`).
/* global jest */

// react-native-keyboard-controller's own stand-ins: no native keyboard tracking under Jest, so
// KeyboardAwareScrollView is a plain ScrollView and the keyboard is always down.
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest')
);
// react-native-worklets' own stand-in: its native module cannot load under Jest.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
