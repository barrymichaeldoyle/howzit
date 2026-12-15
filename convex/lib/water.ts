import type { Id } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import { MAX_DRINKS_PER_DAY } from './tracking'

async function drinksOn(ctx: QueryCtx, profileId: Id<'profiles'>, day: string) {
  return await ctx.db
    .query('drinks')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(MAX_DRINKS_PER_DAY)
}

/** Water drunk on a day, in millilitres. */
export async function waterOn(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<number> {
  let ml = 0
  for (const drink of await drinksOn(ctx, profileId, day)) {
    ml += drink.ml
  }
  return ml
}

/** Adds a drink, or returns false when the day is already full. */
export async function addDrink(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
  ml: number,
): Promise<boolean> {
  if ((await drinksOn(ctx, profileId, day)).length >= MAX_DRINKS_PER_DAY) {
    return false
  }
  await ctx.db.insert('drinks', { profileId, day, ml })
  return true
}

/** Takes off the day's latest drink, or returns false when there is none. */
export async function removeLastDrink(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<boolean> {
  const last = await ctx.db
    .query('drinks')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .order('desc')
    .first()
  if (last === null) {
    return false
  }
  await ctx.db.delete(last._id)
  return true
}
