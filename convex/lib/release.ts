/** The oldest app the backend still serves. Zero means no floor. */
export type Requirements = { minBuild: number; minBundle: number }

/** What the installed app is: its store build and its JavaScript. */
export type Installed = { build: number | null; bundle: number }

export type UpdateNeeded = 'none' | 'store' | 'bundle'

/**
 * Whether the installed app is too old to carry on. A store build under
 * the floor needs the store. JavaScript under the floor can be replaced
 * over the air. An unknown build number never blocks anyone.
 */
export function updateNeeded(
  installed: Installed,
  required: Requirements,
): UpdateNeeded {
  if (installed.build !== null && installed.build < required.minBuild) {
    return 'store'
  }
  return installed.bundle < required.minBundle ? 'bundle' : 'none'
}

/** A floor from a setting. Anything but a whole number is no floor. */
export function floorFrom(raw: string | undefined): number {
  const value = Number(raw)
  return raw !== undefined && Number.isInteger(value) && value > 0 ? value : 0
}
