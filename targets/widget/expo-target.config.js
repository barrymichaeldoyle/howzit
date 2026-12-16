/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'HowzitWidget',
  displayName: 'Howzit',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  colors: {
    $accent: { light: '#C73E06', dark: '#FF7A2E' },
    $widgetBackground: { light: '#FFFFFF', dark: '#1C1C1E' },
    energy: { light: '#FF5A0A', dark: '#FF6A1A' },
    protein: { light: '#1E9E3A', dark: '#A8F000' },
    planned: { light: '#6A3FD0', dark: '#B48CFF' },
  },
  entitlements: {
    // WidgetKit push reloads. Export switches this to production.
    'aps-environment': 'development',
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
