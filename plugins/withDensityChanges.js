// Config plugin: MainActivity handles a change of screen density itself. A foldable's two screens
// can differ in density, and Android would otherwise start the app again as it folds, without what
// was being typed.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/** Adds `density` to an activity's android:configChanges, once. */
function handleDensity(changes = '') {
  const handled = changes.split('|').filter(Boolean);
  return handled.includes('density') ? changes : [...handled, 'density'].join('|');
}

module.exports = (config) =>
  withAndroidManifest(config, (cfg) => {
    const { $ } = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    $['android:configChanges'] = handleDensity($['android:configChanges']);
    return cfg;
  });
module.exports.handleDensity = handleDensity;
