Pod::Spec.new do |s|
  s.name           = 'AppRefresh'
  s.version        = '1.0.0'
  s.summary        = 'Reads the iOS Background App Refresh status'
  s.license        = 'MIT'
  s.author         = 'TwoGether'
  s.homepage       = 'https://github.com/KaalaAadmi/twogether'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
end
