/** Whether a string looks like an ISO 3166 country code such as `ZA`. */
export function isRegion(region: string): boolean {
  return /^[A-Z]{2}$/.test(region)
}

/** A country's English name, or its code when the runtime has no names. */
export function regionName(region: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(region)
    return name === undefined || name === region ? region : name
  } catch {
    return region
  }
}
