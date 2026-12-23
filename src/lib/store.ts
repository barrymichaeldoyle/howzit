import { Platform } from 'react-native'

const android = Platform.OS === 'android'

/** The store this phone buys from, as its owner knows it. */
export const STORE_NAME = android ? 'Google Play' : 'the App Store'

export const STORE_ACCOUNT = android ? 'Google account' : 'Apple ID'

export const SUBSCRIPTIONS_URL = android
  ? 'https://play.google.com/store/account/subscriptions?package=health.howzit.app'
  : 'https://apps.apple.com/account/subscriptions'
