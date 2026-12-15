/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'HowzitComplication',
  displayName: 'Howzit',
  // Must sit under the watch app's identifier.
  bundleIdentifier: '.watchkitapp.complication',
  deploymentTarget: '10.0',
  colors: {
    $accent: '#FF7A2E',
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
