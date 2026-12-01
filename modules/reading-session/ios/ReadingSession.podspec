Pod::Spec.new do |s|
  s.name = 'ReadingSession'
  s.version = '1.0.0'
  s.summary = 'Nookly reading session controls'
  s.description = s.summary
  s.license = 'MIT'
  s.author = 'Nookly'
  s.homepage = 'https://nooklyapp.site'
  s.platforms = { :ios => '16.0' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = 'ReadingSessionModule.swift', 'ReadingSessionState.swift', 'ReadingSessionActivity.swift', 'HomeWidgetState.swift'
  s.frameworks = 'ActivityKit', 'WidgetKit', 'SwiftUI', 'AppIntents'
end
