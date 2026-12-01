// https://docs.expo.dev/guides/customizing-metro/
const http = require('http');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// zxing-wasm's reader .wasm ships as one of the app's own (hashed) assets, so the web build
// serves it from its own origin instead of zxing-wasm's default CDN. expo-sqlite's wa-sqlite
// .wasm is served the same way.
config.resolver.assetExts.push('wasm');

// expo-sqlite on web runs in a worker that talks to the page over SharedArrayBuffer, which
// needs a cross-origin isolated page: COOP `same-origin` and COEP `credentialless`. The
// production web server (Caddy, build plan Phase 6) must send the same two headers.
//
// In development, Expo serves the HTML page from its own middleware, ahead of anything
// `server.enhanceMiddleware` can wrap, so the headers are added to every response the dev
// server writes instead. This only patches the dev server's Node process.
const ISOLATION_HEADERS = {
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
const writeHead = http.ServerResponse.prototype.writeHead;
if (!writeHead.everycodeIsolation) {
  const patched = function (...args) {
    if (!this.headersSent) {
      for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
        if (!this.hasHeader(name)) this.setHeader(name, value);
      }
    }
    return writeHead.apply(this, args);
  };
  patched.everycodeIsolation = true;
  http.ServerResponse.prototype.writeHead = patched;
}

module.exports = config;
