import type { Doc } from '../_generated/dataModel'
import { restFor, workoutItems, type GymItem } from './gym'
import type { WeightUnit } from './weight'
import type { Equipment } from './equipment'

// Started longer ago than this and never finished: left open, not under
// way. The same window the phone's workout bar uses.
const OPEN_MS = 6 * 3_600_000

type PlanRow = Pick<
  Doc<'plans'>,
  | '_id'
  | 'day'
  | 'kind'
  | 'title'
  | 'details'
  | 'doneAt'
  | 'startedAt'
  | 'cardioDone'
>

type LiftRow = {
  day: string
  exercise: string
  weightKg: number
  reps: number[]
  setWeightsKg?: number[]
  timed?: boolean
  // When it was first saved.
  at: number
}

/** One exercise as the watch shows it. Sets keep their order. */
export type WatchItem =
  | {
      kind: 'sets'
      name: string
      plan: string
      timed: boolean
      restSeconds: number
      sets: { weightKg: number; reps: number; done: boolean }[]
    }
  | {
      kind: 'cardio'
      name: string
      plan: string
      minutes: number
      done: boolean
    }

/** The session `/glance/gym` sends the watch. See `watchGym.ts`. */
export type WatchSession = {
  day: string
  unit: WeightUnit
  // Null for sets logged today with no plan behind them.
  planId: string | null
  title: string
  // When the first thing in it was ticked, or null before that.
  startedAt: number | null
  items: WatchItem[]
}

function toWatch(item: GymItem): WatchItem {
  if (item.kind === 'cardio') {
    return {
      kind: 'cardio',
      name: item.name,
      plan: item.plan,
      minutes: item.minutes,
      done: item.done,
    }
  }
  return {
    kind: 'sets',
    name: item.name,
    plan: item.plan,
    timed: item.timed,
    restSeconds: restFor(item),
    sets: item.sets.map(({ weightKg, reps, done }) => ({
      weightKg,
      reps,
      done,
    })),
  }
}

/**
 * The planned workouts the watch could open, best first: the one under
 * way, newest start first, then those planned for today and not begun.
 */
export function watchPlans<T extends PlanRow>(
  plans: readonly T[],
  today: string,
  now: number,
): T[] {
  const open = plans.filter(
    (plan) => plan.kind === 'workout' && plan.doneAt === undefined,
  )
  const started = open
    .filter(
      (plan) => plan.startedAt !== undefined && now - plan.startedAt < OPEN_MS,
    )
    .toSorted((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
  const due = open.filter(
    (plan) => plan.startedAt === undefined && plan.day === today,
  )
  return [...started, ...due]
}

/**
 * What the watch shows: the planned session under way or due today with
 * sets in it, built the way the phone's gym screen builds it. Without one,
 * the sets logged today since the last session was finished, so more can
 * be ticked on the watch. Null when there is neither.
 *
 * `plans` covers yesterday and today, and `lifts` the person's recent
 * history, newest first.
 */
export function watchSession(input: {
  plans: readonly PlanRow[]
  lifts: readonly LiftRow[]
  today: string
  now: number
  unit: WeightUnit
  // The gym they are at, whose weights a planned one is moved to.
  gym?: Equipment | null
}): WatchSession | null {
  const { plans, lifts, today, now, unit } = input
  for (const plan of watchPlans(plans, today, now)) {
    const items = workoutItems({
      details: plan.details,
      cardioDone: plan.cardioDone ?? [],
      lifts,
      today,
      since: plan.startedAt ?? now,
      gym: input.gym ?? null,
    })
    if (items.some((item) => item.kind === 'sets')) {
      return {
        day: today,
        unit,
        planId: plan._id,
        title: plan.title,
        startedAt: plan.startedAt ?? null,
        items: items.map(toWatch),
      }
    }
  }
  // Sets from a session already finished belong to it, not to this one.
  const finished = Math.max(0, ...plans.map((plan) => plan.doneAt ?? 0))
  const fresh = lifts.filter((lift) => lift.day !== today || lift.at > finished)
  const todays = fresh.filter((lift) => lift.day === today)
  if (todays.length === 0) {
    return null
  }
  return {
    day: today,
    unit,
    planId: null,
    title: 'Gym session',
    startedAt: Math.min(...todays.map((lift) => lift.at)),
    items: workoutItems({
      details: '',
      cardioDone: [],
      lifts: fresh,
      today,
    }).map(toWatch),
  }
}
