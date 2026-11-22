Pod::Spec.new do |s|
  s.name = 'BookScanner'
  s.version = '1.0.0'
  s.summary = 'Local book image processing'
  s.description = 'Local book image processing for Nookly'
  s.license = 'MIT'
  s.author = 'Nookly'
  s.homepage = 'https://nooklyapp.site'
  s.platforms = { :ios => '16.0' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
end
