/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch',
  name: 'HowzitWatch',
  displayName: 'Howzit',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '10.0',
  icon: '../../assets/images/icon.png',
  colors: {
    $accent: '#FF7A2E',
    energy: '#FF6A1A',
    protein: '#A8F000',
    energyFrom: '#FF4000',
    energyTo: '#FF9500',
    proteinFrom: '#59E600',
    proteinTo: '#C6FF00',
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
})
