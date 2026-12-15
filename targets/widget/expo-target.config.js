/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'HowzitWidget',
  displayName: 'Howzit',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  colors: {
    $accent: { color: '#C73E06', darkColor: '#FF7A2E' },
    $widgetBackground: { color: '#FFFFFF', darkColor: '#1C1C1E' },
    energy: { color: '#FF5A0A', darkColor: '#FF6A1A' },
    protein: { color: '#1E9E3A', darkColor: '#A8F000' },
    track: { color: '#E5E5EA', darkColor: '#2C2C2E' },
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
