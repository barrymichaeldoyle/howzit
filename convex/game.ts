import { ConvexError, v } from 'convex/values'
import { internalMutation, query } from './_generated/server'
import { findProfile } from './lib/auth'
import { daysEnding, isDay } from './lib/day'
import {
  badgesFor,
  countsOf,
  daysActive,
  earnedDays,
  dayWins,
  dayXp,
  levelFor,
  weekRecap,
  type DayStat,
} from './lib/game'
import { refreshDay } from './lib/stats'

// About 13 months of days. Older days stop counting towards the level,
// which is a fair price for a query that stays small.
const MAX_DAYS = 400

/** Days logged, level, this week's wins and badges, for the dashboard. */
export const summary = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    if (!isDay(args.today)) {
      throw new ConvexError('Day must be YYYY-MM-DD')
    }
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const rows = await ctx.db
      .query('dayStats')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).lte('day', args.today),
      )
      .order('desc')
      .take(MAX_DAYS)
    const stats: DayStat[] = rows
    const done = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).lte('day', args.today),
      )
      .order('desc')
      .take(MAX_DAYS)
    const planDays = done
      .filter((plan) => plan.doneAt !== undefined)
      .map((plan) => plan.day)

    const byDay = new Map(stats.map((stat) => [stat.day, stat]))
    let xp = 0
    for (const stat of stats) {
      xp += dayXp(stat)
    }
    return {
      days: daysActive(stats, args.today),
      level: levelFor(xp),
      today: dayWins(byDay.get(args.today)),
      week: daysEnding(args.today, 7).map((day) => ({
        day,
        wins: dayWins(byDay.get(day)),
      })),
      lastWeek: weekRecap(stats, args.today),
      badges: badgesFor(
        countsOf(stats, planDays.length),
        earnedDays(stats, planDays),
      ),
    }
  },
})

/**
 * Rebuilds every day summary for every profile. For data logged before the
 * summaries existed. Run with `npx convex run game:backfill`.
 */
export const backfill = internalMutation({
  args: {},
  handler: async (ctx) => {
    let days = 0
    for (const profile of await ctx.db.query('profiles').take(500)) {
      const seen = new Set<string>()
      for (const table of ['entries', 'workouts', 'weights'] as const) {
        const rows = await ctx.db
          .query(table)
          .withIndex('by_profile_and_day', (q) =>
            q.eq('profileId', profile._id),
          )
          .take(4000)
        for (const row of rows) {
          seen.add(row.day)
        }
      }
      for (const day of seen) {
        await refreshDay(ctx, profile._id, day)
      }
      days += seen.size
    }
    return `Rebuilt ${days} days.`
  },
})
