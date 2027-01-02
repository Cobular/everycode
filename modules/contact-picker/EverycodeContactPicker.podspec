Pod::Spec.new do |s|
  s.name           = 'EverycodeContactPicker'
  s.version        = '0.1.0'
  s.summary        = 'Picks one contact, number or address in the system contact picker'
  s.homepage       = 'https://github.com/crypt-o-graphic/everycode'
  s.license        = 'AGPL-3.0-or-later'
  s.author         = 'Everycode'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Contacts', 'ContactsUI'

  s.source_files = 'ios/**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }

  install_modules_dependencies(s) if respond_to?(:install_modules_dependencies, true)
end
