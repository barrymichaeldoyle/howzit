/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'HowzitWidget',
  displayName: 'Howzit',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  colors: {
    $accent: { light: '#C23A05', dark: '#FF7A2E' },
    $widgetBackground: { light: '#FFFFFF', dark: '#1C1C1E' },
    energy: { light: '#FF5A0A', dark: '#FF6A1A' },
    protein: { light: '#1E9E3A', dark: '#A8F000' },
    energyFrom: { light: '#E03C00', dark: '#FF4000' },
    energyTo: { light: '#FF5A0A', dark: '#FF9500' },
    proteinFrom: { light: '#13802F', dark: '#59E600' },
    proteinTo: { light: '#1FA63C', dark: '#C6FF00' },
    planned: { light: '#6A3FD0', dark: '#B48CFF' },
  },
  entitlements: {
    // WidgetKit push reloads. Export switches this to production.
    'aps-environment': 'development',
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
