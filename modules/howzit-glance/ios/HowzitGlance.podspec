Pod::Spec.new do |s|
  s.name           = 'HowzitGlance'
  s.version        = '1.0.0'
  s.summary        = 'Hands the glance key to the widgets and the watch'
  s.author         = 'Howzit'
  s.homepage       = 'https://howzit.barrymichaeldoyle.com'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.frameworks = 'WidgetKit', 'WatchConnectivity'
end
