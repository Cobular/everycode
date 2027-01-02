// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addPods } = require('../../app.plugin.js') as {
  addPods: (contents: string) => string;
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
  it('pins the zxing-cpp pod to the official v3.2.0 commit, corrects its build settings and adds Jackalope', () => {
    expect(addPods(podfile)).toBe(`target 'Everycode' do
  use_expo_modules!
  # @everycode/zxing: zxing-cpp pod
  pod 'zxing-cpp', :git => 'https://github.com/zxing-cpp/zxing-cpp.git', :commit => 'f66b8ab4909e2ce33a1dc68add372e8d2ef99007'
  # @everycode/zxing: Jackalope pod
  pod 'Jackalope', :path => '../packages/jackalope'

  config = use_native_modules!(config_command)

  post_install do |installer|
    # @everycode/zxing: zxing-cpp build settings
    installer.pods_project.targets.each do |target|
      next unless target.name == 'zxing-cpp'
      target.build_configurations.each do |config|
        config.build_settings['USE_HEADERMAP'] = 'NO'
        defines = Array(config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] || '$(inherited)')
        config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] = defines + ['ZXING_ENABLE_UNICODE=1']
      end
    end
    react_native_post_install(installer)
  end
end
`);
  });

  it('is idempotent', () => {
    const once = addPods(podfile);
    expect(addPods(once)).toBe(once);
  });
});
