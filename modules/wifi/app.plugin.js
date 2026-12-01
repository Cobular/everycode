// Config plugin for the Wi-Fi module: the Hotspot Configuration entitlement on iOS, and on
// Android the one permission network suggestions need (the Android 11+ add-network sheet
// needs none).
const { AndroidConfig, withEntitlementsPlist } = require('expo/config-plugins');

const HOTSPOT_ENTITLEMENT = 'com.apple.developer.networking.HotspotConfiguration';
const ANDROID_PERMISSIONS = ['android.permission.CHANGE_WIFI_STATE'];

function addHotspotEntitlement(entitlements) {
  return { ...entitlements, [HOTSPOT_ENTITLEMENT]: true };
}

const withWifi = (config) => {
  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults = addHotspotEntitlement(cfg.modResults);
    return cfg;
  });
  config = AndroidConfig.Permissions.withPermissions(config, ANDROID_PERMISSIONS);
  return config;
};

module.exports = withWifi;
module.exports.addHotspotEntitlement = addHotspotEntitlement;
module.exports.HOTSPOT_ENTITLEMENT = HOTSPOT_ENTITLEMENT;
module.exports.ANDROID_PERMISSIONS = ANDROID_PERMISSIONS;
