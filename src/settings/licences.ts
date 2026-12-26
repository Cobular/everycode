/**
 * Settings → About → Open-source licences. Mirrors THIRD_PARTY_NOTICES.md; keep the two in
 * step when adding a dependency.
 */
export interface LicenceEntry {
  name: string;
  licence: string;
  url: string;
}

export const LICENCES: readonly LicenceEntry[] = [
  { name: 'zxing-cpp', licence: 'Apache-2.0', url: 'https://github.com/zxing-cpp/zxing-cpp' },
  { name: 'libzueci', licence: 'BSD-3-Clause', url: 'https://github.com/gitlost/zueci' },
  { name: 'zxing-wasm', licence: 'MIT, Apache-2.0', url: 'https://github.com/Sec-ant/zxing-wasm' },
  { name: 'stb_image', licence: 'MIT or public domain', url: 'https://github.com/nothings/stb' },
  { name: 'zint', licence: 'BSD-3-Clause', url: 'https://github.com/zint/zint' },
  { name: 'bwip-js', licence: 'MIT', url: 'https://github.com/metafloor/bwip-js' },
  {
    name: 'Barcode Writer in Pure PostScript',
    licence: 'MIT',
    url: 'https://github.com/bwipp/postscriptbarcode',
  },
  { name: 'OCR-B font', licence: 'Public domain, unrestricted', url: 'https://ctan.org/pkg/ocr-b' },
  {
    name: 'OCR-A font (inside bwip-js, unused)',
    licence: 'Free use, not for profit',
    url: 'https://ctan.org/pkg/ocr-a',
  },
  {
    name: 'react-native-vision-camera',
    licence: 'MIT',
    url: 'https://github.com/margelo/react-native-vision-camera',
  },
  { name: 'react-native-nitro-modules', licence: 'MIT', url: 'https://github.com/margelo/nitro' },
  {
    name: 'react-native-nitro-image',
    licence: 'MIT',
    url: 'https://github.com/mrousavy/react-native-nitro-image',
  },
  {
    name: 'react-native-reanimated and react-native-worklets',
    licence: 'MIT',
    url: 'https://github.com/software-mansion/react-native-reanimated',
  },
  {
    name: 'react-native-svg',
    licence: 'MIT',
    url: 'https://github.com/software-mansion/react-native-svg',
  },
  {
    name: 'react-native-keyboard-controller',
    licence: 'MIT',
    url: 'https://github.com/kirillzyusko/react-native-keyboard-controller',
  },
  { name: 'SQLite', licence: 'Public domain', url: 'https://sqlite.org/copyright.html' },
  { name: 'Expo and Expo SDK modules', licence: 'MIT', url: 'https://github.com/expo/expo' },
  {
    name: 'Google Play services location (Android)',
    licence: 'Android SDK License',
    url: 'https://developer.android.com/studio/terms',
  },
  { name: 'React Native', licence: 'MIT', url: 'https://github.com/facebook/react-native' },
  { name: 'React', licence: 'MIT', url: 'https://github.com/facebook/react' },
];
