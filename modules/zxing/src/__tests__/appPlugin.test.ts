// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addZxingPod } = require('../../app.plugin.js') as {
  addZxingPod: (contents: string) => string;
};

// The shape of the Podfile `expo prebuild` writes for SDK 58.
const podfile = `target 'Everycode' do
  use_expo_modules!

  config = use_native_modules!(config_command)

  post_install do |installer|
    react_native_post_install(installer)
  end
end
`;

describe('zxing config plugin', () => {
  it('pins the zxing-cpp pod to the official v3.2.0 commit and turns off its header maps', () => {
    expect(addZxingPod(podfile)).toBe(`target 'Everycode' do
  use_expo_modules!
  # @everycode/zxing: zxing-cpp pod
  pod 'zxing-cpp', :git => 'https://github.com/zxing-cpp/zxing-cpp.git', :commit => 'f66b8ab4909e2ce33a1dc68add372e8d2ef99007'

  config = use_native_modules!(config_command)

  post_install do |installer|
    # @everycode/zxing: no header maps for zxing-cpp
    installer.pods_project.targets.each do |target|
      next unless target.name == 'zxing-cpp'
      target.build_configurations.each { |config| config.build_settings['USE_HEADERMAP'] = 'NO' }
    end
    react_native_post_install(installer)
  end
end
`);
  });

  it('is idempotent', () => {
    const once = addZxingPod(podfile);
    expect(addZxingPod(once)).toBe(once);
  });
});
