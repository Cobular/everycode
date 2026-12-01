// Config plugin for the zxing module: camera and photo permissions, and the zxing-cpp pod.
const { AndroidConfig, withInfoPlist, withPodfile } = require('expo/config-plugins');

// v3.2.0, pinned by commit so a moved tag can't change what we build.
const ZXING_CPP_COMMIT = 'f66b8ab4909e2ce33a1dc68add372e8d2ef99007';
const POD_MARKER = '# @everycode/zxing: zxing-cpp pod';
const POD_LINE = `pod 'zxing-cpp', :git => 'https://github.com/zxing-cpp/zxing-cpp.git', :commit => '${ZXING_CPP_COMMIT}'`;
const POST_INSTALL_MARKER = '# @everycode/zxing: no header maps for zxing-cpp';
// zxing-cpp has headers named Point.h, Matrix.h, Range.h…; Xcode's header maps resolve those
// to React Native's react/renderer/graphics headers (and <float.h> to its Float.h on a
// case-insensitive disk). Without header maps the pod finds its own headers first.
const POST_INSTALL_LINES = [
  POST_INSTALL_MARKER,
  'installer.pods_project.targets.each do |target|',
  "  next unless target.name == 'zxing-cpp'",
  "  target.build_configurations.each { |config| config.build_settings['USE_HEADERMAP'] = 'NO' }",
  'end',
];

const DEFAULT_CAMERA = 'Everycode reads codes with the camera. Nothing is uploaded.';
const DEFAULT_PHOTOS = 'Everycode reads codes in the photos you choose. Nothing is uploaded.';

/** Inserts `lines` after the line matching `anchor`, at its indent (or one level deeper). */
function insertAfter(contents, anchor, lines, what, nested = false) {
  const match = contents.match(anchor);
  if (!match) {
    throw new Error(`zxing config plugin: could not find ${what} in the Podfile`);
  }
  const indent = nested ? `${match[1]}  ` : match[1];
  const block = lines.map((line) => `${indent}${line}`).join('\n');
  return contents.replace(anchor, `${match[0]}\n${block}`);
}

/**
 * CocoaPods trunk only has zxing-cpp 2.2.0, so point the pod at the official v3 tag, and
 * turn off header maps for it.
 */
function addZxingPod(contents) {
  if (!contents.includes(POD_MARKER)) {
    contents = insertAfter(
      contents,
      /^([ \t]*)use_expo_modules!.*$/m,
      [POD_MARKER, POD_LINE],
      'use_expo_modules!'
    );
  }
  if (!contents.includes(POST_INSTALL_MARKER)) {
    contents = insertAfter(
      contents,
      /^([ \t]*)post_install do \|installer\|.*$/m,
      POST_INSTALL_LINES,
      'post_install',
      true
    );
  }
  return contents;
}

const withZxing = (config, props = {}) => {
  const cameraPermission = props.cameraPermission ?? DEFAULT_CAMERA;
  const photosPermission = props.photosPermission ?? DEFAULT_PHOTOS;

  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSCameraUsageDescription = cameraPermission;
    cfg.modResults.NSPhotoLibraryUsageDescription = photosPermission;
    return cfg;
  });
  config = AndroidConfig.Permissions.withPermissions(config, ['android.permission.CAMERA']);
  config = withPodfile(config, (cfg) => {
    cfg.modResults.contents = addZxingPod(cfg.modResults.contents);
    return cfg;
  });
  return config;
};

module.exports = withZxing;
module.exports.addZxingPod = addZxingPod;
