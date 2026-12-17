// How the Progress page changes as history builds up. The thresholds count
// days with food or training logged, ever.

/** Days logged before the trend charts replace the stat cards. */
export const CHART_DAYS = 7
/** Days logged before weeks are compared with each other. */
const COMPARE_DAYS = 28
/** Logged days a single chart needs in its range before it is drawn. */
export const CHART_POINTS = 2

export type Tier = 'empty' | 'early' | 'trends' | 'compare'

export function tierFor(daysLogged: number): Tier {
  if (daysLogged <= 0) {
    return 'empty'
  }
  if (daysLogged < CHART_DAYS) {
    return 'early'
  }
  return daysLogged < COMPARE_DAYS ? 'trends' : 'compare'
}

export type DayTotal = {
  day: string
  energyKj: number
  proteinG: number
  // Null on a day whose entries all predate these estimates.
  fibreG?: number | null
  satFatG?: number | null
  minutes: number
  logged: boolean
}

export type Summary = {
  // Days with food logged.
  logged: number
  // Averages over those days. Zero when there are none.
  energyKj: number
  proteinG: number
  // Training, over every day in the span.
  minutes: number
  trainedDays: number
}

/**
 * A span of days in a few numbers. Averages count only days with food
 * logged, so a missed day does not read as a day of eating nothing. `skip`
 * names a day still being eaten, left out of the averages while other
 * logged days exist.
 */
export function summarise(days: DayTotal[], skip?: string): Summary {
  const everyLogged = days.filter((day) => day.logged)
  const finished = everyLogged.filter((day) => day.day !== skip)
  const logged = finished.length > 0 ? finished : everyLogged
  const mean = (pick: (day: DayTotal) => number) =>
    logged.length === 0
      ? 0
      : logged.reduce((sum, day) => sum + pick(day), 0) / logged.length
  return {
    logged: logged.length,
    energyKj: mean((day) => day.energyKj),
    proteinG: mean((day) => day.proteinG),
    minutes: days.reduce((sum, day) => sum + day.minutes, 0),
    trainedDays: days.filter((day) => day.minutes > 0).length,
  }
}

/**
 * A day's average of fibre or saturated fat, over the logged days that
 * have a figure for it. `within` counts the days that met `test`. Like
 * `summarise`, a day still being eaten is left out while others exist.
 */
export function gramsAverage(
  days: DayTotal[],
  pick: (day: DayTotal) => number | null | undefined,
  test: (grams: number) => boolean,
  skip?: string,
): { average: number; days: number; within: number } {
  const known = days.flatMap((day) => {
    const grams = pick(day)
    return day.logged && typeof grams === 'number'
      ? [{ day: day.day, grams }]
      : []
  })
  const finished = known.filter((one) => one.day !== skip)
  const counted = finished.length > 0 ? finished : known
  return {
    average:
      counted.length === 0
        ? 0
        : counted.reduce((sum, one) => sum + one.grams, 0) / counted.length,
    days: counted.length,
    within: counted.filter((one) => test(one.grams)).length,
  }
}

/** "up 6", "down 12" or "the same", for a change shown without judgement. */
export function changeText(now: number, before: number, unit: string): string {
  const change = Math.round(now) - Math.round(before)
  return change === 0
    ? 'the same as the week before'
    : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} ${unit}`
}
