// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// zxing-wasm's reader .wasm ships as one of the app's own (hashed) assets, so the web build
// serves it from its own origin instead of zxing-wasm's default CDN.
config.resolver.assetExts.push('wasm');

module.exports = config;
