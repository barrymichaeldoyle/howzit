import type { EnergyUnit } from '@/convex/lib/energy'

// Countries that put kilojoules on food labels.
const KILOJOULE_REGIONS = new Set(['ZA', 'AU', 'NZ'])
// Countries that weigh in pounds and measure height in feet.
const IMPERIAL_REGIONS = new Set(['US', 'LR', 'MM'])

/** The country in a locale tag such as `en-ZA` or `zh-Hans-CN`, if any. */
export function regionOf(locale: string): string | null {
  const region = locale.split(/[-_]/).find((part) => /^[A-Z]{2}$/.test(part))
  return region ?? null
}

/**
 * The units a phone's region suggests. A first guess for onboarding, which
 * the person can change there. Energy starts in calories everywhere,
 * because that is what gyms, trainers and other fitness apps count in,
 * even where the labels are in kilojoules.
 */
export function unitsFor(locale: string): {
  metric: boolean
  energyUnit: EnergyUnit
  // Whether food labels here are in kilojoules, which is worth a mention
  // when the default is calories.
  labelsInKj: boolean
} {
  const region = regionOf(locale)
  return {
    metric: region === null || !IMPERIAL_REGIONS.has(region),
    energyUnit: 'kcal',
    labelsInKj: region !== null && KILOJOULE_REGIONS.has(region),
  }
}

/** The phone's own locale, or '' when it cannot be read. */
export function deviceLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return ''
  }
}
