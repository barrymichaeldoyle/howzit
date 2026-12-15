import { ConvexError, v } from 'convex/values'
import { mutation } from './_generated/server'
import { requireProfile } from './lib/auth'
import { isCurrentDay, isDay } from './lib/day'
import { isDrinkMl } from './lib/tracking'
import { addDrink, removeLastDrink } from './lib/water'

// Water a person adds or takes off by hand, from the buttons on Today.
// Only today: the buttons show nowhere else.

function requireToday(day: string) {
  if (!isDay(day) || !isCurrentDay(day, Date.now())) {
    throw new ConvexError('Check the date and time on your phone')
  }
}

export const add = mutation({
  args: { day: v.string(), ml: v.number() },
  handler: async (ctx, args) => {
    requireToday(args.day)
    if (!isDrinkMl(args.ml)) {
      throw new ConvexError('That is not an amount of water')
    }
    const profile = await requireProfile(ctx)
    if (!(await addDrink(ctx, profile._id, args.day, args.ml))) {
      throw new ConvexError('That is a lot of water for one day')
    }
  },
})

export const removeLast = mutation({
  args: { day: v.string() },
  handler: async (ctx, args) => {
    requireToday(args.day)
    const profile = await requireProfile(ctx)
    await removeLastDrink(ctx, profile._id, args.day)
  },
})
