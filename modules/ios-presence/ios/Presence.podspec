Pod::Spec.new do |s|
  s.name           = 'Presence'
  s.version        = '1.0.0'
  s.summary        = 'Low-power background location that uploads by itself'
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
