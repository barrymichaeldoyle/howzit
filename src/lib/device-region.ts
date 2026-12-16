import { getLocales } from 'expo-localization'

import { deviceLocale, regionOf } from './units'

/**
 * The country from the phone's Region setting, such as `ZA`. This can
 * differ from the language: English (UK) on a phone set to South Africa
 * gives `ZA`. Falls back to the locale tag, then null.
 */
export function deviceRegion(): string | null {
  try {
    const region = getLocales()[0]?.regionCode
    if (region !== undefined && region !== null && /^[A-Z]{2}$/.test(region)) {
      return region
    }
  } catch {
    // Read from the locale tag below.
  }
  return regionOf(deviceLocale())
}
