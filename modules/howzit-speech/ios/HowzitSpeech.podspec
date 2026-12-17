Pod::Spec.new do |s|
  s.name           = 'HowzitSpeech'
  s.version        = '1.0.0'
  s.summary        = 'Dictation on Apple SpeechAnalyzer, iOS 26 and later'
  s.author         = 'Howzit'
  s.homepage       = 'https://howzit.barrymichaeldoyle.com'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.frameworks = 'Speech', 'AVFoundation'
end
