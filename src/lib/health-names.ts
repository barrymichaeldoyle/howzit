// Names for workouts read from Apple Health. Apple names an activity in
// camel case ("traditionalStrengthTraining"). The log wants "Strength
// training".

const NAMES: Record<string, string> = {
  running: 'Run',
  walking: 'Walk',
  cycling: 'Ride',
  hiking: 'Hike',
  swimming: 'Swim',
  rowing: 'Row',
  traditionalStrengthTraining: 'Strength training',
  functionalStrengthTraining: 'Strength training',
  highIntensityIntervalTraining: 'Interval training',
  coreTraining: 'Core training',
  mixedCardio: 'Cardio',
  crossTraining: 'Cross training',
  elliptical: 'Elliptical',
  stairClimbing: 'Stair climbing',
  mindAndBody: 'Mind and body',
  preparationAndRecovery: 'Recovery',
  other: 'Workout',
}

/** "traditionalStrengthTraining" as "Strength training". */
export function activityName(key: string | undefined): string {
  if (key === undefined || key === '') {
    return 'Workout'
  }
  const known = NAMES[key]
  if (known !== undefined) {
    return known
  }
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** "Run, 5.2 km", with the distance when Apple Health recorded one. */
export function workoutName(
  key: string | undefined,
  metres: number | undefined,
): string {
  const name = activityName(key)
  if (metres === undefined || !(metres >= 100)) {
    return name
  }
  const km = Math.round(metres / 100) / 10
  return `${name}, ${km} km`
}
