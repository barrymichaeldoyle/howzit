import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation, query, type QueryCtx } from './_generated/server'
import {
  allowance,
  daysUntil,
  FREE_COACH_REPLIES_PER_WEEK,
  planOf,
  trialEnd,
  WEEK_MS,
} from './lib/access'
import { findProfile } from './lib/auth'
import { QUICK_MODEL } from './lib/coach'

// A free person sends at most 20 messages a day, so a week is 280 of
// theirs and as many replies.
const WEEK_OF_MESSAGES = 600

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * When each counted full-coach reply of the last week was written, and how
 * many full-coach replies there were in the last 24 hours.
 */
export async function replyCounts(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  now: number,
): Promise<{ counted: number[]; fullToday: number }> {
  const week = await ctx.db
    .query('messages')
    .withIndex('by_profile', (q) =>
      q.eq('profileId', profileId).gt('_creationTime', now - WEEK_MS),
    )
    .take(WEEK_OF_MESSAGES)
  return {
    counted: week
      .filter((message) => message.counted === true)
      .map((message) => message._creationTime),
    fullToday: week.filter(
      (message) =>
        message._creationTime > now - DAY_MS &&
        message.role === 'assistant' &&
        message.heldBack !== true &&
        message.model !== undefined &&
        !message.model.startsWith(QUICK_MODEL),
    ).length,
  }
}

/** The signed-in person's plan and what is left of it. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const now = Date.now()
    const plan = planOf(profile, now)
    return {
      plan,
      trialDaysLeft: plan === 'trial' ? daysUntil(trialEnd(profile), now) : 0,
      coachPerWeek: FREE_COACH_REPLIES_PER_WEEK,
      coachLeft:
        plan === 'free'
          ? allowance((await replyCounts(ctx, profile._id, now)).counted, now)
              .left
          : null,
    }
  },
})

/**
 * Sets what a person is entitled to. The purchase webhook will call this.
 * Until then it is for support and testing:
 *
 *   npx convex run access:set '{"profileId":"...","trialEndsAt":0}'
 */
export const set = internalMutation({
  args: {
    profileId: v.id('profiles'),
    trialEndsAt: v.optional(v.number()),
    plusUntil: v.optional(v.number()),
  },
  handler: async (ctx, { profileId, ...fields }) => {
    await ctx.db.patch(profileId, fields)
  },
})

/**
 * Applies a purchase event from the store. An event older than the last
 * one applied is dropped, since the store does not promise their order.
 */
export const fromPurchase = internalMutation({
  args: {
    customerIds: v.array(v.string()),
    plusUntil: v.number(),
    sentAt: v.number(),
  },
  handler: async (ctx, { customerIds, plusUntil, sentAt }) => {
    for (const customerId of customerIds) {
      const profileId = ctx.db.normalizeId('profiles', customerId)
      const profile = profileId === null ? null : await ctx.db.get(profileId)
      if (profile === null) {
        continue
      }
      if ((profile.purchaseEventAt ?? 0) <= sentAt) {
        await ctx.db.patch(profile._id, {
          plusUntil,
          purchaseEventAt: sentAt,
        })
      }
      return
    }
  },
})
