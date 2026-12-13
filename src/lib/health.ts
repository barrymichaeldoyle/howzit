import {
  CategoryValueSleepAnalysis,
  isHealthDataAvailable,
  queryCategorySamples,
  queryStatisticsForQuantity,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit'
import { Platform } from 'react-native'
import { shiftDay } from '@/convex/lib/day'
import type { HealthFigures } from '@/convex/lib/health'
import { minutesCovered } from '@/lib/sleep'

// Reading from Apple Health. Howzit never writes to it.

const KJ_PER_KCAL = 4.184

const READ = [
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKCategoryTypeIdentifierSleepAnalysis',
] as const

const ASLEEP: readonly CategoryValueSleepAnalysis[] = [
  CategoryValueSleepAnalysis.asleepUnspecified,
  CategoryValueSleepAnalysis.asleepCore,
  CategoryValueSleepAnalysis.asleepDeep,
  CategoryValueSleepAnalysis.asleepREM,
]

export function healthAvailable(): boolean {
  return Platform.OS === 'ios' && isHealthDataAvailable()
}

/**
 * Shows Apple's sheet the first time and does nothing after that. Apple
 * does not say what the person allowed, so a refusal looks like no data.
 */
export async function askForHealth(): Promise<void> {
  await requestAuthorization({ toRead: READ })
}

/** Local midnight at the start of a `YYYY-MM-DD` day. */
function startOf(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** One figure, or undefined when Apple Health has nothing or refuses. */
async function figure(read: () => Promise<number | undefined>) {
  try {
    return await read()
  } catch {
    return undefined
  }
}

/** What Apple Health holds for one day in the phone's timezone. */
export async function readHealthDay(
  day: string,
): Promise<{ day: string } & HealthFigures> {
  const startDate = startOf(day)
  const endDate = startOf(shiftDay(day, 1))
  const filter = { date: { startDate, endDate } }

  const activeKcal = await figure(async () => {
    const found = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      ['cumulativeSum'],
      { filter, unit: 'kcal' },
    )
    return found.sumQuantity?.quantity
  })
  const steps = await figure(async () => {
    const found = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierStepCount',
      ['cumulativeSum'],
      { filter, unit: 'count' },
    )
    return found.sumQuantity?.quantity
  })
  const restingHr = await figure(async () => {
    const found = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierRestingHeartRate',
      ['discreteAverage'],
      { filter, unit: 'count/min' },
    )
    return found.averageQuantity?.quantity
  })
  const hrvMs = await figure(async () => {
    const found = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
      ['discreteAverage'],
      { filter, unit: 'ms' },
    )
    return found.averageQuantity?.quantity
  })
  // The night that ended on this day: from 6pm the evening before to noon.
  const sleepMinutes = await figure(async () => {
    const evening = new Date(startDate.getTime() - 6 * 60 * 60 * 1000)
    const noon = new Date(startDate.getTime() + 12 * 60 * 60 * 1000)
    const samples = await queryCategorySamples(
      'HKCategoryTypeIdentifierSleepAnalysis',
      { filter: { date: { startDate: evening, endDate: noon } }, limit: 0 },
    )
    return minutesCovered(
      samples
        .filter((sample) => ASLEEP.includes(sample.value))
        .map((sample) => ({
          start: sample.startDate.getTime(),
          end: sample.endDate.getTime(),
        })),
    )
  })

  return {
    day,
    ...(activeKcal === undefined ? {} : { activeKj: activeKcal * KJ_PER_KCAL }),
    ...(steps === undefined ? {} : { steps }),
    ...(restingHr === undefined ? {} : { restingHr }),
    ...(hrvMs === undefined ? {} : { hrvMs }),
    ...(sleepMinutes === undefined ? {} : { sleepMinutes }),
  }
}
