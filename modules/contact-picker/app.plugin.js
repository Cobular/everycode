// Config plugin for the contact picker. Android 16 and older need READ_CONTACTS to read the contact
// that was picked; from Android 17 the system's picker hands it over, so the app doesn't have it.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const READ_CONTACTS = 'android.permission.READ_CONTACTS';
const LAST_SDK = '36';

/** Works whether or not another plugin (expo-contacts) has already added the permission. */
function limitReadContacts(androidManifest) {
  AndroidConfig.Permissions.ensurePermission(androidManifest, READ_CONTACTS);
  for (const permission of androidManifest.manifest['uses-permission']) {
    if (permission.$['android:name'] === READ_CONTACTS) {
      permission.$['android:maxSdkVersion'] = LAST_SDK;
    }
  }
  return androidManifest;
}

const withContactPicker = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = limitReadContacts(cfg.modResults);
    return cfg;
  });

module.exports = withContactPicker;
module.exports.limitReadContacts = limitReadContacts;
