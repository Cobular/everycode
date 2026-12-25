// How the Settings stack is presented over the rest of the app.
import type { NativeStackNavigationOptions } from 'expo-router';

export function settingsPresentation(os: string): NativeStackNavigationOptions {
  // A page sheet. A formSheet sizes its first ScrollView to the whole sheet, ignoring the nested
  // stack's header, so the bottom of Settings could not be scrolled into view.
  if (os === 'ios') return { presentation: 'modal' };
  // A screen of its own, as Material has it. A bottom sheet takes every vertical drag that no
  // nested-scrolling view has claimed, and a Compose list is not one, so Settings didn't scroll.
  if (os === 'android') return {};
  return {
    presentation: 'formSheet',
    sheetAllowedDetents: [1],
    sheetGrabberVisible: true,
    sheetCornerRadius: 34,
  };
}
