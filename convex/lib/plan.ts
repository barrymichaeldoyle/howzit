import { v, type Infer } from 'convex/values'
import { internal } from '../_generated/api'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { shiftDay, WEEKDAYS, weekdayOf } from './day'
import { refreshDay } from './stats'

export const planKind = v.union(v.literal('workout'), v.literal('meal'))
export type PlanKind = Infer<typeof planKind>

export const weekday = v.union(...WEEKDAYS.map((name) => v.literal(name)))

// Enough for three meals and a session on every day of the week.
export const MAX_ROUTINES = 30

// How far ahead something can be planned.
export const MAX_DAYS_AHEAD = 14
// Enough for a full day of meals and a session, with room to spare.
export const MAX_PLANS_PER_DAY = 12

/** What ticking a plan off put in the log. */
type Logged =
  | { kind: 'workout'; id: Id<'workouts'> }
  | { kind: 'entry'; id: Id<'entries'> }

// The meal a plan is for, which the Today list already shows by time.
const MEAL = '(breakfast|lunch|dinner|supper|snack|dessert)'
const MEAL_LABEL = new RegExp(`^${MEAL}\\s*:\\s*`, 'i')
const MEAL_ONLY = new RegExp(`^${MEAL}\\s*:?$`, 'i')

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * A planned meal's name as it reads in the log: "Lunch: chicken and veg"
 * becomes "Chicken and veg". The plan's notes stay with the plan, since
 * they read as instructions, unless the title only names the meal, as in
 * "Dinner" with "Chicken stir-fry" in the notes.
 */
export function loggedName(title: string, details: string): string {
  const name = title.trim()
  if (MEAL_ONLY.test(name)) {
    const food = details.trim()
    return food === '' ? name : `${name.replace(/:$/, '')}: ${food}`
  }
  return capitalised(name.replace(MEAL_LABEL, '').trim())
}

// Kinds of training, each with the words that name it. Planned titles are
// the coach's ("Run, 4 km easy", "Gym, full body"). Logged ones are the
// coach's too, or Apple Health's and Garmin's ("Run", "Strength training").
const ACTIVITIES: readonly (readonly [string, RegExp])[] = [
  ['run', /\b(run|running|jog|jogging|parkrun)\b/],
  ['ride', /\b(ride|riding|cycle|cycling|bike|biking|spin)\b/],
  ['swim', /\b(swim|swimming)\b/],
  ['walk', /\b(walk|walking|hike|hiking)\b/],
  ['row', /\b(row|rowing)\b/],
  [
    'strength',
    /\b(gym|strength|weights|lifting|legs|push|pull|upper body|lower body|full body)\b/,
  ],
  ['yoga', /\b(yoga|pilates|mobility|stretch|stretching)\b/],
  ['intervals', /\b(hiit|intervals?|circuit|crossfit)\b/],
]

/**
 * The kind of training a workout's name is about, from the first word
 * that names one. Null when it names none, such as "Workout".
 */
export function activityOf(name: string): string | null {
  const text = name.toLowerCase()
  let found: { kind: string; at: number } | null = null
  for (const [kind, words] of ACTIVITIES) {
    const at = text.search(words)
    if (at !== -1 && (found === null || at < found.at)) {
      found = { kind, at }
    }
  }
  return found?.kind ?? null
}

/**
 * The open planned workout that a session just logged stands for: the only
 * one on the day of the same kind. Null when none or several match, since
 * then there is no telling which it was.
 */
export function plannedTwin<
  T extends Pick<Doc<'plans'>, 'kind' | 'title' | 'doneAt'>,
>(plans: readonly T[], logged: string): T | null {
  const kind = activityOf(logged)
  if (kind === null) {
    return null
  }
  const twins = plans.filter(
    (plan) =>
      plan.kind === 'workout' &&
      plan.doneAt === undefined &&
      activityOf(plan.title) === kind,
  )
  return twins.length === 1 ? (twins[0] ?? null) : null
}

/**
 * Ticks off the planned workout a logged session stands for, so the day
 * does not count both: the session done and the one still planned. Returns
 * the plan's title, or null when nothing was ticked off.
 */
export async function tickPlannedTwin(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
  logged: string,
): Promise<string | null> {
  const plans = await ctx.db
    .query('plans')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(MAX_PLANS_PER_DAY * 2)
  const twin = plannedTwin(plans, logged)
  if (twin === null) {
    return null
  }
  await ctx.db.patch(twin._id, { doneAt: Date.now() })
  return twin.title
}

/**
 * Marks a plan done. With `log`, it also goes into the log as planned: a
 * workout with its minutes and energy, a meal with its energy and protein.
 * Without, only the tick is set, for when the real thing differed and has
 * been logged separately.
 */
export async function completePlan(
  ctx: MutationCtx,
  plan: Doc<'plans'>,
  log: boolean,
): Promise<Logged | null> {
  await ctx.db.patch(plan._id, { doneAt: Date.now() })
  if (!log) {
    return null
  }
  let logged: Logged
  if (plan.kind === 'workout') {
    const id = await ctx.db.insert('workouts', {
      profileId: plan.profileId,
      day: plan.day,
      description: plan.title,
      minutes: plan.minutes,
      energyKj: plan.energyKj,
    })
    logged = { kind: 'workout', id }
  } else {
    const id = await ctx.db.insert('entries', {
      profileId: plan.profileId,
      day: plan.day,
      description: loggedName(plan.title, plan.details).slice(0, 200),
      energyKj: plan.energyKj,
      proteinG: plan.proteinG,
      source: 'estimate',
    })
    logged = { kind: 'entry', id }
  }
  await refreshDay(ctx, plan.profileId, plan.day)
  return logged
}

/**
 * Puts a routine into the plan on each of its weekdays after
 * `plannedThrough`, up to and including `through`. A day that already has
 * the same item is left alone and linked to the routine. Returns the days
 * it now sits on.
 */
export async function fillRoutine(
  ctx: MutationCtx,
  routine: Doc<'routines'>,
  through: string,
): Promise<string[]> {
  const days: string[] = []
  for (
    let day = shiftDay(routine.plannedThrough, 1);
    day <= through;
    day = shiftDay(day, 1)
  ) {
    if (weekdayOf(day) !== routine.weekday) {
      continue
    }
    const sameDay = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', routine.profileId).eq('day', day),
      )
      .take(MAX_PLANS_PER_DAY)
    const twin = sameDay.find(
      (plan) =>
        plan.kind === routine.kind &&
        plan.title.toLowerCase() === routine.title.toLowerCase(),
    )
    if (twin !== undefined) {
      if (twin.routineId === undefined) {
        await ctx.db.patch(twin._id, { routineId: routine._id })
      }
      days.push(day)
      continue
    }
    if (sameDay.length >= MAX_PLANS_PER_DAY) {
      continue
    }
    await ctx.db.insert('plans', {
      profileId: routine.profileId,
      day,
      kind: routine.kind,
      title: routine.title,
      details: routine.details,
      minutes: routine.minutes,
      energyKj: routine.energyKj,
      proteinG: routine.proteinG,
      routineId: routine._id,
    })
    days.push(day)
  }
  if (through > routine.plannedThrough) {
    await ctx.db.patch(routine._id, { plannedThrough: through })
  }
  return days
}

/**
 * Deletes a planned item, and takes it off the person's Garmin when it was
 * sent there, so the watch does not offer a workout that is gone.
 */
export async function dropPlan(
  ctx: MutationCtx,
  plan: Doc<'plans'>,
): Promise<void> {
  await ctx.db.delete(plan._id)
  if (plan.garminWorkoutId !== undefined) {
    await ctx.scheduler.runAfter(0, internal.garminWorkouts.unsend, {
      profileId: plan.profileId,
      garminWorkoutId: plan.garminWorkoutId,
    })
  }
}
