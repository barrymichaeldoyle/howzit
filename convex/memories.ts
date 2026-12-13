import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'

/** What the coach has remembered about the caller, oldest first. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const memories = await ctx.db
      .query('memories')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(200)
    return memories.toReversed().map(({ _id, text }) => ({ _id, text }))
  },
})

export const remove = mutation({
  args: { memoryId: v.id('memories') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const memory = await ctx.db.get(args.memoryId)
    if (memory === null || memory.profileId !== profile._id) {
      throw new ConvexError('That is not one of your memories')
    }
    await ctx.db.delete(memory._id)
  },
})
