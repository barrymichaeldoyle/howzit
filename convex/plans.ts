import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { daysEnding, isCurrentDay, isDay, shiftDay } from './lib/day'
import { completePlan, dropPlan, MAX_DAYS_AHEAD } from './lib/plan'
import { refreshDay } from './lib/stats'

/**
 * What is planned from `from` onwards, for `count` days, oldest first. The
 * Today screen shows one day of it and the reminders use the week ahead.
 */
export const range = query({
  args: { from: v.string(), count: v.number() },
  handler: async (ctx, args) => {
    if (!isDay(args.from)) {
      throw new ConvexError('Day must be YYYY-MM-DD')
    }
    if (
      !Number.isInteger(args.count) ||
      args.count < 1 ||
      args.count > MAX_DAYS_AHEAD + 1
    ) {
      throw new ConvexError(`Count must be 1 to ${MAX_DAYS_AHEAD + 1}`)
    }
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const last = shiftDay(args.from, args.count - 1)
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', args.from).lte('day', last),
      )
      .take(200)
    return daysEnding(last, args.count).map((day) => ({
      day,
      plans: plans
        .filter((plan) => plan.day === day)
        .map((plan) => ({
          _id: plan._id,
          kind: plan.kind,
          title: plan.title,
          details: plan.details,
          minutes: plan.minutes,
          energyKj: plan.energyKj,
          proteinG: plan.proteinG,
          done: plan.doneAt !== undefined,
          repeats: plan.routineId !== undefined,
        })),
    }))
  },
})

/** One planned item, for its own screen. Null once it is removed. */
export const get = query({
  args: { planId: v.id('plans') },
  handler: async (ctx, args) => {
    const profile = await findProfile(ctx)
    const plan = await ctx.db.get(args.planId)
    if (profile === null || plan === null || plan.profileId !== profile._id) {
      return null
    }
    return {
      _id: plan._id,
      day: plan.day,
      kind: plan.kind,
      title: plan.title,
      details: plan.details,
      minutes: plan.minutes,
      energyKj: plan.energyKj,
      done: plan.doneAt !== undefined,
      repeats: plan.routineId !== undefined,
      onGarmin: plan.garminWorkoutId !== undefined,
      ...(plan.startedAt === undefined ? {} : { startedAt: plan.startedAt }),
      cardioDone: plan.cardioDone ?? [],
    }
  },
})

/**
 * A workout started in the gym screen and not finished yet, for the way
 * back to it from Today and the chat. Null when there is none. The phone
 * decides when one left open is too old to offer, so this stays free of
 * the clock and cached.
 */
export const active = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    if (!isDay(args.today)) {
      throw new ConvexError('Day must be YYYY-MM-DD')
    }
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q
          .eq('profileId', profile._id)
          .gte('day', shiftDay(args.today, -1))
          .lte('day', args.today),
      )
      .take(100)
    // The most recently started, when more than one was left open.
    const open = plans
      .filter((plan) => plan.kind === 'workout' && plan.doneAt === undefined)
      .reduce<(typeof plans)[number] | undefined>(
        (newest, plan) =>
          plan.startedAt !== undefined &&
          (newest?.startedAt === undefined || plan.startedAt > newest.startedAt)
            ? plan
            : newest,
        undefined,
      )
    return open === undefined || open.startedAt === undefined
      ? null
      : { _id: open._id, title: open.title, startedAt: open.startedAt }
  },
})

async function ownPlan(
  ctx: Parameters<typeof requireProfile>[0],
  planId: Parameters<typeof ctx.db.get<'plans'>>[0],
) {
  const profile = await requireProfile(ctx)
  const plan = await ctx.db.get(planId)
  if (plan === null || plan.profileId !== profile._id) {
    throw new ConvexError('That is not in your plan')
  }
  return plan
}

/** Ticks a plan off and logs it as planned. `today` is the device's day. */
export const complete = mutation({
  args: { planId: v.id('plans'), today: v.string() },
  handler: async (ctx, args) => {
    if (!isDay(args.today) || !isCurrentDay(args.today, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const plan = await ownPlan(ctx, args.planId)
    if (plan.day > args.today) {
      throw new ConvexError('That is planned for a later day')
    }
    if (plan.doneAt !== undefined) {
      return null
    }
    await completePlan(ctx, plan, true)
    return null
  },
})

export const remove = mutation({
  args: { planId: v.id('plans') },
  handler: async (ctx, args) => {
    const plan = await ownPlan(ctx, args.planId)
    await dropPlan(ctx, plan)
    // A planned session changes the day's energy target.
    await refreshDay(ctx, plan.profileId, plan.day)
    return null
  },
})
