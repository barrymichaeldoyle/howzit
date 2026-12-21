import {
  BiologicalSex,
  CategoryValueSleepAnalysis,
  getBiologicalSexAsync,
  getDateOfBirthAsync,
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryCategorySamples,
  queryQuantitySamples,
  queryStatisticsForQuantity,
  queryWorkoutSamples,
  requestAuthorization,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit'
import { Platform } from 'react-native'
import { localDay, shiftDay } from '@/convex/lib/day'
import type { HealthFigures, Night } from '@/convex/lib/health'
import type { HealthWorkout } from '@/convex/lib/healthImport'
import { workoutName } from '@/lib/health-names'
import {
  minutesCovered,
  nightShape,
  type SleepSample,
} from '@/convex/lib/sleep'

// Reading from Apple Health. Howzit never writes to it.

const KJ_PER_KCAL = 4.184

const READ = [
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKQuantityTypeIdentifierBodyMass',
  'HKQuantityTypeIdentifierHeight',
  'HKWorkoutTypeIdentifier',
  'HKCharacteristicTypeIdentifierDateOfBirth',
  'HKCharacteristicTypeIdentifierBiologicalSex',
] as const

const ASLEEP: ReadonlySet<CategoryValueSleepAnalysis> = new Set([
  CategoryValueSleepAnalysis.asleepUnspecified,
  CategoryValueSleepAnalysis.asleepCore,
  CategoryValueSleepAnalysis.asleepDeep,
  CategoryValueSleepAnalysis.asleepREM,
])

// Values only a watch writes, which name the stage or a time awake.
const STAGED: ReadonlySet<CategoryValueSleepAnalysis> = new Set([
  CategoryValueSleepAnalysis.awake,
  CategoryValueSleepAnalysis.asleepCore,
  CategoryValueSleepAnalysis.asleepDeep,
  CategoryValueSleepAnalysis.asleepREM,
])

const pad = (value: number) => String(value).padStart(2, '0')

/** "HH:MM" on the phone's clock, where the person is. */
function clockTime(ms: number): string {
  const at = new Date(ms)
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`
}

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

// `AuthorizationRequestStatus.shouldRequest`: Apple has a type in the
// list that it has not asked this person about yet.
const SHOULD_REQUEST = 1

/**
 * Whether Apple's sheet would show if asked now. True on a first run, and
 * again after an update that reads something new.
 */
export async function healthNeedsAsking(): Promise<boolean> {
  try {
    const status = await getRequestStatusForAuthorization({ toRead: READ })
    return Number(status) === SHOULD_REQUEST
  } catch {
    return false
  }
}

/** Local midnight at the start of a `YYYY-MM-DD` day. */
function startOf(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** One figure, or undefined when Apple Health has nothing or refuses. */
async function figure<T>(read: () => Promise<T | undefined>) {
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
  const sleep = await figure(async () => {
    const evening = new Date(startDate.getTime() - 6 * 60 * 60 * 1000)
    const noon = new Date(startDate.getTime() + 12 * 60 * 60 * 1000)
    const samples = await queryCategorySamples(
      'HKCategoryTypeIdentifierSleepAnalysis',
      { filter: { date: { startDate: evening, endDate: noon } }, limit: 0 },
    )
    const spans = samples.flatMap((sample): SleepSample[] => {
      const awake = sample.value === CategoryValueSleepAnalysis.awake
      if (!awake && !ASLEEP.has(sample.value)) {
        return []
      }
      return [
        {
          start: sample.startDate.getTime(),
          end: sample.endDate.getTime(),
          kind: awake ? 'awake' : 'asleep',
          staged: STAGED.has(sample.value),
          source: sample.sourceRevision?.source.bundleIdentifier ?? '',
        },
      ]
    })
    const shape = nightShape(spans)
    const night: Night | undefined =
      shape === null
        ? undefined
        : {
            bedTime: clockTime(shape.start),
            wakeTime: clockTime(shape.end),
            awakeMinutes: shape.awakeMinutes,
            wakeCount: shape.wakeCount,
          }
    return {
      minutes: minutesCovered(spans.filter((span) => span.kind === 'asleep')),
      night,
    }
  })
  const sleepMinutes = sleep?.minutes
  const night = sleep?.night

  return {
    day,
    ...(activeKcal === undefined ? {} : { activeKj: activeKcal * KJ_PER_KCAL }),
    ...(steps === undefined ? {} : { steps }),
    ...(restingHr === undefined ? {} : { restingHr }),
    ...(hrvMs === undefined ? {} : { hrvMs }),
    ...(sleepMinutes === undefined ? {} : { sleepMinutes }),
    ...(night === undefined ? {} : { night }),
  }
}

// The library reports a workout in fixed units: seconds, kilocalories and
// metres, whatever the phone is set to.

/** Workouts Apple Health holds from local midnight on `from` to now. */
export async function readHealthWorkouts(
  from: string,
): Promise<HealthWorkout[]> {
  try {
    const samples = await queryWorkoutSamples({
      filter: { date: { startDate: startOf(from) } },
      limit: 0,
      ascending: true,
    })
    return samples.map((sample) => ({
      id: sample.uuid,
      day: localDay(sample.startDate),
      description: workoutName(
        WorkoutActivityType[sample.workoutActivityType],
        sample.totalDistance?.quantity,
      ),
      minutes: sample.duration.quantity / 60,
      energyKj: (sample.totalEnergyBurned?.quantity ?? 0) * KJ_PER_KCAL,
    }))
  } catch {
    return []
  }
}

/** The last weigh-in of each day from `from` to now, oldest first. */
export async function readHealthWeights(
  from: string,
): Promise<{ day: string; kg: number }[]> {
  try {
    const samples = await queryQuantitySamples(
      'HKQuantityTypeIdentifierBodyMass',
      {
        filter: { date: { startDate: startOf(from) } },
        limit: 0,
        ascending: true,
        unit: 'kg',
      },
    )
    const byDay = new Map<string, number>()
    for (const sample of samples) {
      byDay.set(localDay(sample.startDate), sample.quantity)
    }
    return [...byDay].map(([day, kg]) => ({ day, kg }))
  } catch {
    return []
  }
}

export type HealthProfile = {
  sex?: 'female' | 'male'
  birthYear?: number
  heightCm?: number
  weightKg?: number
}

/** What Apple Health knows about the person, to save them typing it. */
export async function readHealthProfile(): Promise<HealthProfile> {
  const profile: HealthProfile = {}
  const sex = await figure(async () => Number(await getBiologicalSexAsync()))
  if (sex === Number(BiologicalSex.female)) {
    profile.sex = 'female'
  } else if (sex === Number(BiologicalSex.male)) {
    profile.sex = 'male'
  }
  const born = await figure(async () =>
    (await getDateOfBirthAsync())?.getFullYear(),
  )
  if (born !== undefined) {
    profile.birthYear = born
  }
  const latest = async (
    type: 'HKQuantityTypeIdentifierHeight' | 'HKQuantityTypeIdentifierBodyMass',
    unit: 'cm' | 'kg',
  ) =>
    figure(async () => {
      const found = await queryQuantitySamples(type, {
        limit: 1,
        ascending: false,
        unit,
      })
      return found[0]?.quantity
    })
  const heightCm = await latest('HKQuantityTypeIdentifierHeight', 'cm')
  if (heightCm !== undefined) {
    profile.heightCm = heightCm
  }
  const weightKg = await latest('HKQuantityTypeIdentifierBodyMass', 'kg')
  if (weightKg !== undefined) {
    profile.weightKg = weightKg
  }
  return profile
}

const RECENT_DAYS = 14

/** Recent steps and training, for suggesting an activity level. */
export async function readRecentActivity(today: string): Promise<{
  stepsPerDay: number | undefined
  workoutsPerWeek: number
}> {
  const from = shiftDay(today, -RECENT_DAYS)
  const steps = await figure(async () => {
    const found = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierStepCount',
      ['cumulativeSum'],
      {
        filter: { date: { startDate: startOf(from), endDate: startOf(today) } },
        unit: 'count',
      },
    )
    return found.sumQuantity?.quantity
  })
  const workouts = (await readHealthWorkouts(from)).filter(
    (workout) => workout.day < today,
  )
  return {
    stepsPerDay:
      steps === undefined || steps <= 0 ? undefined : steps / RECENT_DAYS,
    workoutsPerWeek: (workouts.length / RECENT_DAYS) * 7,
  }
}

const HEALTH_KINDS = [
  'sleep',
  'steps',
  'active',
  'restingHr',
  'hrv',
  'workouts',
  'weight',
] as const
export type HealthKind = (typeof HEALTH_KINDS)[number]

const STATUS_DAYS = 30

async function some(read: () => Promise<readonly unknown[]>): Promise<boolean> {
  try {
    return (await read()).length > 0
  } catch {
    return false
  }
}

/**
 * Which kinds of data came back from the last 30 days. Apple never says
 * whether reading was allowed, so "nothing found" is all that can be known:
 * it may be switched off, or there may be nothing recorded.
 */
export async function readHealthStatus(
  today: string,
): Promise<Record<HealthKind, boolean>> {
  const startDate = startOf(shiftDay(today, -STATUS_DAYS))
  const filter = { date: { startDate } }
  const quantity = (
    type:
      | 'HKQuantityTypeIdentifierStepCount'
      | 'HKQuantityTypeIdentifierActiveEnergyBurned'
      | 'HKQuantityTypeIdentifierRestingHeartRate'
      | 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN'
      | 'HKQuantityTypeIdentifierBodyMass',
  ) => some(() => queryQuantitySamples(type, { filter, limit: 1 }))
  return {
    sleep: await some(() =>
      queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
        filter,
        limit: 1,
      }),
    ),
    steps: await quantity('HKQuantityTypeIdentifierStepCount'),
    active: await quantity('HKQuantityTypeIdentifierActiveEnergyBurned'),
    restingHr: await quantity('HKQuantityTypeIdentifierRestingHeartRate'),
    hrv: await quantity('HKQuantityTypeIdentifierHeartRateVariabilitySDNN'),
    workouts: await some(() => queryWorkoutSamples({ filter, limit: 1 })),
    weight: await quantity('HKQuantityTypeIdentifierBodyMass'),
  }
}
