import { ConvexError, v, type ObjectType } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isCurrentDay, isDay } from './lib/day'
import { cardioMet, sessionEnergyKj, strengthEnergyKj } from './lib/gymEnergy'
import { MAX_LIFTS_PER_DAY, saveLift } from './lib/lift'
import { completePlan } from './lib/plan'
import { refreshDay } from './lib/stats'
import { watchTwin } from './lib/watchSession'

// Enough for a couple of years of three sessions a week, about six
// exercises each, while staying one cheap read.
const HISTORY = 1500

/**
 * Every exercise the person has logged, newest day first, for the
 * strength history on Progress and each exercise's own screen.
 */
export const history = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const lifts = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(HISTORY)
    return lifts.map(
      ({
        _id,
        _creationTime,
        day,
        exercise,
        weightKg,
        reps,
        setWeightsKg,
        timed,
      }) => ({
        _id,
        // When it was first saved, so a session can leave out lifts from
        // an earlier one the same day.
        at: _creationTime,
        day,
        exercise,
        weightKg,
        reps,
        ...(setWeightsKg === undefined ? {} : { setWeightsKg }),
        ...(timed === true ? { timed } : {}),
      }),
    )
  },
})

const MAX_SESSION_MINUTES = 300
const MAX_SETS = 20
const MAX_REPS = 1000
const MAX_KG = 1000
const MAX_NAME = 80

/** Throws unless `today` is the device's real day. */
function checkToday(today: string) {
  if (!isDay(today) || !isCurrentDay(today, Date.now())) {
    throw new ConvexError('Check the date and time on your phone')
  }
}

/** A plan of the person's own that can be worked on today. */
async function workablePlan(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  planId: Id<'plans'>,
  today: string,
): Promise<Doc<'plans'>> {
  const plan = await ctx.db.get(planId)
  if (plan === null || plan.profileId !== profileId) {
    throw new ConvexError('That is not in your plan')
  }
  if (plan.day > today) {
    throw new ConvexError('That is planned for a later day')
  }
  return plan
}

/** Marks a plan as started, the first time something in it is done. */
async function start(ctx: MutationCtx, plan: Doc<'plans'>) {
  if (plan.startedAt === undefined && plan.doneAt === undefined) {
    await ctx.db.patch(plan._id, { startedAt: Date.now() })
  }
}

function cleanName(name: string): string {
  const clean = name.trim().slice(0, MAX_NAME)
  if (clean === '') {
    throw new ConvexError('Name the exercise')
  }
  return clean
}

export const setsArgs = {
  today: v.string(),
  exercise: v.string(),
  sets: v.array(v.object({ weightKg: v.number(), reps: v.number() })),
  timed: v.optional(v.boolean()),
  planId: v.optional(v.id('plans')),
}

/**
 * Saves an exercise's done sets as they are ticked off in the gym screen,
 * so leaving the screen loses nothing. Each call carries every done set
 * and replaces what was saved for that exercise today. No sets removes it.
 * With a plan, the plan counts as started.
 */
export const logSets = mutation({
  args: setsArgs,
  handler: async (ctx, args) => {
    await saveSets(ctx, await requireProfile(ctx), args)
    return null
  },
})

/** `logSets` for a known person, shared with the watch. */
export async function saveSets(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  args: ObjectType<typeof setsArgs>,
): Promise<null> {
  checkToday(args.today)
  const exercise = cleanName(args.exercise)
  if (args.sets.length > MAX_SETS) {
    throw new ConvexError(`At most ${MAX_SETS} sets`)
  }
  for (const set of args.sets) {
    const fine =
      Number.isFinite(set.weightKg) &&
      set.weightKg >= 0 &&
      set.weightKg <= MAX_KG &&
      Number.isInteger(set.reps) &&
      set.reps > 0 &&
      set.reps <= MAX_REPS
    if (!fine) {
      throw new ConvexError(`Check the sets for ${exercise}`)
    }
  }
  if (args.planId !== undefined) {
    const plan = await workablePlan(ctx, profile._id, args.planId, args.today)
    await start(ctx, plan)
  }
  if (args.sets.length === 0) {
    const saved = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', args.today),
      )
      .take(MAX_LIFTS_PER_DAY)
    const same = saved.find(
      (lift) => lift.exercise.toLowerCase() === exercise.toLowerCase(),
    )
    if (same !== undefined) {
      await ctx.db.delete(same._id)
    }
    return null
  }
  const weights = args.sets.map((set) => set.weightKg)
  const weightKg = Math.max(...weights)
  await saveLift(ctx, profile._id, args.today, {
    exercise,
    weightKg,
    reps: args.sets.map((set) => set.reps),
    ...(weights.every((kg) => kg === weightKg)
      ? {}
      : { setWeightsKg: weights }),
    ...(args.timed === true ? { timed: true } : {}),
  })
  return null
}

/**
 * Ticks a part of a planned workout done in minutes, such as a warm-up
 * on the rower, on or off. It counts in the time the plan is logged with,
 * so it is kept on the plan rather than logged on its own.
 */
export const tickCardioArgs = {
  today: v.string(),
  planId: v.id('plans'),
  name: v.string(),
  minutes: v.number(),
  done: v.boolean(),
}

export const tickCardio = mutation({
  args: tickCardioArgs,
  handler: async (ctx, args) =>
    await tickCardioFor(ctx, await requireProfile(ctx), args),
})

/** `tickCardio` for a known person, shared with the watch. */
export async function tickCardioFor(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  args: ObjectType<typeof tickCardioArgs>,
): Promise<null> {
  checkToday(args.today)
  const plan = await workablePlan(ctx, profile._id, args.planId, args.today)
  const name = cleanName(args.name)
  const minutes = Math.min(Math.max(Math.round(args.minutes), 1), 600)
  const others = (plan.cardioDone ?? []).filter(
    (part) => part.name.toLowerCase() !== name.toLowerCase(),
  )
  await ctx.db.patch(plan._id, {
    cardioDone: args.done ? [...others, { name, minutes }] : others,
  })
  await start(ctx, plan)
  return null
}

/**
 * Logs cardio done outside a plan, such as ten minutes on the bike, as a
 * workout of its own with a rough energy figure. Returns its id so it can
 * be taken back off.
 */
export const logCardio = mutation({
  args: { today: v.string(), name: v.string(), minutes: v.number() },
  handler: async (ctx, args) => {
    checkToday(args.today)
    const profile = await requireProfile(ctx)
    const name = cleanName(args.name)
    const minutes = Math.min(Math.max(Math.round(args.minutes), 1), 600)
    const id = await ctx.db.insert('workouts', {
      profileId: profile._id,
      day: args.today,
      description: name,
      minutes,
      energyKj: sessionEnergyKj(minutes, cardioMet(name), profile.weightKg),
    })
    await refreshDay(ctx, profile._id, args.today)
    return id
  },
})

/**
 * Finishes a gym session with no plan behind it. The sets are already
 * saved, so this logs the session itself, for its time and the energy it
 * adds to the day.
 */
export const finishFreeArgs = {
  today: v.string(),
  minutes: v.number(),
  exercises: v.array(v.string()),
}

export const finishFree = mutation({
  args: finishFreeArgs,
  handler: async (ctx, args) =>
    await finishFreeFor(ctx, await requireProfile(ctx), args),
})

/** `finishFree` for a known person, shared with the watch. */
export async function finishFreeFor(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  args: ObjectType<typeof finishFreeArgs>,
): Promise<null> {
  checkToday(args.today)
  const minutes = Math.min(
    Math.max(Math.round(args.minutes), 1),
    MAX_SESSION_MINUTES,
  )
  const names = args.exercises
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .slice(0, MAX_LIFTS_PER_DAY)
  const description =
    names.length === 0
      ? 'Gym session'
      : `Gym: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
  const watched = await watchedSession(ctx, profile._id, args.today)
  if (watched !== undefined) {
    // The watch already has this session, measured. It takes the
    // exercises as its name and keeps its own time and energy.
    await ctx.db.patch(watched._id, {
      description: description.slice(0, 200),
      gym: true,
    })
  } else {
    // Until a watch's recording of it arrives, if one does.
    await ctx.db.insert('workouts', {
      profileId: profile._id,
      day: args.today,
      description: description.slice(0, 200),
      minutes,
      energyKj: strengthEnergyKj(minutes, profile.weightKg),
      gym: true,
    })
  }
  await refreshDay(ctx, profile._id, args.today)
  return null
}

/** The watch's strength workout on the day that no gym session claimed. */
async function watchedSession(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<Doc<'workouts'> | undefined> {
  const logged = await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(50)
  return watchTwin(logged)
}

/**
 * Finishes a planned session from the gym screen: the plan is ticked off
 * and logged with the minutes it really took. Sets are saved as they are
 * ticked, with `logSets`. Older versions of the app send them here
 * instead, so they are still taken.
 */
export const finishSessionArgs = {
  today: v.string(),
  planId: v.id('plans'),
  minutes: v.number(),
  lifts: v.optional(
    v.array(
      v.object({
        exercise: v.string(),
        weightKg: v.number(),
        reps: v.array(v.number()),
      }),
    ),
  ),
}

export const finishSession = mutation({
  args: finishSessionArgs,
  handler: async (ctx, args) =>
    await finishSessionFor(ctx, await requireProfile(ctx), args),
})

/** `finishSession` for a known person, shared with the watch. */
export async function finishSessionFor(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  args: ObjectType<typeof finishSessionArgs>,
): Promise<null> {
  checkToday(args.today)
  const plan = await workablePlan(ctx, profile._id, args.planId, args.today)
  const lifts = args.lifts ?? []
  if (lifts.length > MAX_LIFTS_PER_DAY) {
    throw new ConvexError(`At most ${MAX_LIFTS_PER_DAY} exercises`)
  }
  for (const lift of lifts) {
    const exercise = lift.exercise.trim().slice(0, MAX_NAME)
    const fine =
      exercise !== '' &&
      Number.isFinite(lift.weightKg) &&
      lift.weightKg >= 0 &&
      lift.weightKg <= MAX_KG &&
      lift.reps.length > 0 &&
      lift.reps.length <= MAX_SETS &&
      lift.reps.every(
        (reps) => Number.isInteger(reps) && reps > 0 && reps <= 200,
      )
    if (!fine) {
      throw new ConvexError(`Check the sets for ${lift.exercise}`)
    }
    await saveLift(ctx, profile._id, args.today, { ...lift, exercise })
  }
  // Looked for even when the plan is done: the watch's workout ticks off
  // its planned twin when it arrives first.
  const watched = await watchedSession(ctx, profile._id, args.today)
  if (watched !== undefined) {
    // The watch already has this session, measured, so the plan is
    // ticked off and the watch's workout takes its name.
    if (plan.doneAt === undefined) {
      await completePlan(ctx, { ...plan, day: args.today }, false)
    }
    await ctx.db.patch(watched._id, { description: plan.title, gym: true })
    await refreshDay(ctx, profile._id, args.today)
    if (plan.day !== args.today) {
      await refreshDay(ctx, profile._id, plan.day)
    }
  } else if (plan.doneAt === undefined) {
    const logged = await completePlan(ctx, { ...plan, day: args.today }, true)
    const minutes = Math.min(
      Math.max(Math.round(args.minutes), 0),
      MAX_SESSION_MINUTES,
    )
    if (logged?.kind === 'workout') {
      // Energy scales with the time it really took.
      const energyKj =
        minutes > 0 && plan.minutes > 0
          ? (plan.energyKj * minutes) / plan.minutes
          : plan.energyKj
      await ctx.db.patch(logged.id, {
        ...(minutes > 0 ? { minutes, energyKj } : {}),
        gym: true,
      })
      await refreshDay(ctx, profile._id, args.today)
    }
    if (plan.day !== args.today) {
      // Done on a later day than planned: the planned day's target drops
      // the session it no longer expects.
      await refreshDay(ctx, profile._id, plan.day)
    }
  }
  return null
}
