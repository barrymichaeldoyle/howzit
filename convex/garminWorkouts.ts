import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  type ActionCtx,
} from './_generated/server'
import { garminAccess } from './garmin'
import { garminWorkout } from './lib/garminWorkout'

// Puts a planned workout on the person's Garmin watch through Garmin's
// Training API: the workout itself, then a schedule for its day. Only when
// they ask, from the plan on Today or by telling the coach.

const WORKOUT_URL = 'https://apis.garmin.com/workoutportal/workout/v2'
const WORKOUT_BY_ID_URL = 'https://apis.garmin.com/training-api/workout/v2'
const SCHEDULE_URL = 'https://apis.garmin.com/training-api/schedule/'

const NOT_ALLOWED =
  'Garmin has not let Howzit send workouts. Allow workout import for Howzit in Garmin Connect, under Connected Apps.'

export const planToSend = internalQuery({
  args: { profileId: v.id('profiles'), planId: v.string() },
  handler: async (ctx, { profileId, planId }) => {
    const id = ctx.db.normalizeId('plans', planId)
    const plan = id === null ? null : await ctx.db.get(id)
    return plan === null || plan.profileId !== profileId ? null : plan
  },
})

export const markSent = internalMutation({
  args: { planId: v.id('plans'), garminWorkoutId: v.number() },
  handler: async (ctx, { planId, garminWorkoutId }) => {
    if ((await ctx.db.get(planId)) !== null) {
      await ctx.db.patch(planId, { garminWorkoutId })
    }
  },
})

/** Why Garmin turned a call down, in words for the person. */
function refusal(status: number): string {
  if (status === 401 || status === 403 || status === 412) {
    return NOT_ALLOWED
  }
  if (status === 429) {
    return 'Garmin is taking too many requests just now. Try again in a few minutes.'
  }
  return `Garmin did not take the workout (error ${status}). Try again later.`
}

async function deleteWorkout(token: string, workoutId: number): Promise<void> {
  const response = await fetch(`${WORKOUT_BY_ID_URL}/${workoutId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  // Gone already, perhaps deleted on the watch or in Garmin Connect.
  if (!response.ok && response.status !== 404) {
    console.error('Garmin workout delete failed', response.status)
  }
}

/**
 * Sends a planned workout to the person's Garmin and schedules it on its
 * day. Resolves to what happened, in words, or throws a ConvexError with
 * the reason it could not be sent.
 */
export async function sendPlan(
  ctx: ActionCtx,
  profileId: Id<'profiles'>,
  planId: string,
  today: string,
): Promise<string> {
  const plan = await ctx.runQuery(internal.garminWorkouts.planToSend, {
    profileId,
    planId,
  })
  if (plan === null) {
    throw new ConvexError(`No planned item with id ${planId}.`)
  }
  if (plan.kind !== 'workout') {
    throw new ConvexError('Only a planned workout can go to a Garmin watch.')
  }
  if (plan.day < today) {
    throw new ConvexError('That day has passed.')
  }
  const access = await garminAccess(ctx, profileId)
  if (access === null) {
    throw new ConvexError('Connect Garmin in Profile first.')
  }
  if (!access.permissions.includes('WORKOUT_IMPORT')) {
    throw new ConvexError(NOT_ALLOWED)
  }
  const headers = {
    Authorization: `Bearer ${access.token}`,
    'Content-Type': 'application/json',
  }
  // Sent again after a change: the old copy goes, with its schedule.
  if (plan.garminWorkoutId !== undefined) {
    await deleteWorkout(access.token, plan.garminWorkoutId)
  }
  const created = await fetch(WORKOUT_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(garminWorkout(plan)),
  })
  if (!created.ok) {
    console.error(
      'Garmin workout create failed',
      created.status,
      await created.text(),
    )
    throw new ConvexError(refusal(created.status))
  }
  const body: unknown = await created.json()
  const workoutId =
    typeof body === 'object' &&
    body !== null &&
    'workoutId' in body &&
    typeof body.workoutId === 'number'
      ? body.workoutId
      : null
  if (workoutId === null) {
    throw new ConvexError('Garmin did not say whether it took the workout.')
  }
  await ctx.runMutation(internal.garminWorkouts.markSent, {
    planId: plan._id,
    garminWorkoutId: workoutId,
  })
  const scheduled = await fetch(SCHEDULE_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ workoutId, date: plan.day }),
  })
  if (!scheduled.ok) {
    console.error('Garmin schedule failed', scheduled.status)
    return `${plan.title} is in their Garmin workouts, but Garmin would not put it on ${plan.day}, so it is not on the calendar.`
  }
  return `${plan.title} is on their Garmin for ${plan.day}. It syncs to the watch next time the watch connects.`
}

/** Sends a planned workout to Garmin, from Today. */
export const send = action({
  args: { planId: v.id('plans'), today: v.string() },
  handler: async (ctx, { planId, today }): Promise<null> => {
    const profileId = await ctx.runQuery(internal.garmin.profileOf, {})
    if (profileId === null) {
      throw new ConvexError('Sign in again to send workouts')
    }
    await sendPlan(ctx, profileId, planId, today)
    return null
  },
})

/** Takes a removed plan's workout off the person's Garmin. */
export const unsend = internalAction({
  args: { profileId: v.id('profiles'), garminWorkoutId: v.number() },
  handler: async (ctx, { profileId, garminWorkoutId }) => {
    const access = await garminAccess(ctx, profileId)
    if (access !== null) {
      await deleteWorkout(access.token, garminWorkoutId)
    }
  },
})
