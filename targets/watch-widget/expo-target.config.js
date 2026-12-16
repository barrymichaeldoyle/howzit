/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'HowzitComplication',
  displayName: 'Howzit',
  // Must sit under the watch app's identifier.
  bundleIdentifier: '.watchkitapp.widget',
  deploymentTarget: '10.0',
  colors: {
    $accent: '#FF7A2E',
    energy: '#FF6A1A',
    protein: '#A8F000',
  },
  entitlements: {
    // WidgetKit push reloads. Export switches this to production.
    'aps-environment': 'development',
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
