import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { FOOD_LIMIT } from './coachData'
import { findProfile, requireProfile } from './lib/auth'

/** Packaged foods the coach saved from labels, A to Z. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const foods = await ctx.db
      .query('foods')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .take(FOOD_LIMIT)
    return foods
      .map(({ _id, name, serving, energyKj, proteinG }) => ({
        _id,
        name,
        serving,
        energyKj,
        proteinG,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name))
  },
})

export const remove = mutation({
  args: { foodId: v.id('foods') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const food = await ctx.db.get(args.foodId)
    if (food === null || food.profileId !== profile._id) {
      throw new ConvexError('That is not one of your saved foods')
    }
    await ctx.db.delete(food._id)
  },
})
