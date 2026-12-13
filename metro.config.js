// Sentry's wrapper around Expo's default config. It stamps each bundle
// with a debug id so a crash report can be matched to its source map.
const { getSentryExpoConfig } = require('@sentry/react-native/metro')

module.exports = getSentryExpoConfig(__dirname)
