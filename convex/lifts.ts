import { query } from './_generated/server'
import { findProfile } from './lib/auth'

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
    return lifts.map(({ _id, day, exercise, weightKg, reps }) => ({
      _id,
      day,
      exercise,
      weightKg,
      reps,
    }))
  },
})
