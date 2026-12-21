import { ConvexError, v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import {
  internalMutation,
  internalQuery,
  type QueryCtx,
} from './_generated/server'
import { countBy, isWelcome, usageReport } from './lib/admin'

/*
 * The database side of `adminMcp.ts`, where the people running Howzit
 * read across everyone's data. Every function here only reads, apart from
 * `record`, which writes the audit trail.
 *
 * A person is named by their profile id and nothing else: no name, email,
 * notes or photo. Message text is shown as written, so it can still hold
 * whatever someone chose to tell the coach.
 */

/**
 * Rows read per query. A message can carry a long thinking summary, so
 * this stays well under Convex's limit on bytes read.
 */
const MAX_SCAN = 2000
/** People listed at most, busiest first. */
const MAX_PEOPLE = 200

const range = { start: v.number(), end: v.number() }

function iso(at: number): string {
  return new Date(at).toISOString()
}

/**
 * A note naming every list that hit MAX_SCAN, so a figure that stopped
 * short is never read as the whole.
 */
function capped(counts: Record<string, number>): { note?: string } {
  const full = Object.entries(counts)
    .filter(([, count]) => count >= MAX_SCAN)
    .map(([name]) => name)
  return full.length === 0
    ? {}
    : { note: `Only the first ${MAX_SCAN} ${full.join(', ')} were counted.` }
}

async function profileOf(
  ctx: QueryCtx,
  person: string,
): Promise<Id<'profiles'>> {
  const id = ctx.db.normalizeId('profiles', person)
  if (id === null || (await ctx.db.get(id)) === null) {
    throw new ConvexError(
      `Nobody has the id ${person}. Take ids from list_people or read_messages.`,
    )
  }
  return id
}

/** Figures for a range: signups, chat volume, errors, cost, reports. */
export const usage = internalQuery({
  args: range,
  handler: async (ctx, { start, end }) => {
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const joined = await ctx.db
      .query('profiles')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const gaps = await ctx.db
      .query('gaps')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const feedback = await ctx.db
      .query('feedback')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    return {
      ...usageReport(
        messages.map((message) => ({
          profileId: message.profileId,
          role: message.role,
          status: message.status,
          photo: message.imageId !== undefined,
          labelScan: message.scan === 'label',
          heldBack: message.heldBack === true,
          model: message.model,
          costUsd: message.costUsd,
          tells: message.tells,
        })),
      ),
      signedUp: joined.length,
      onboarded: joined.filter((profile) => profile.onboardedAt !== undefined)
        .length,
      gapReports: countBy(gaps.map((gap) => gap.kind)),
      feedback: countBy(feedback.map((row) => row.kind)),
      ...capped({
        messages: messages.length,
        signups: joined.length,
        'gap reports': gaps.length,
        'feedback reports': feedback.length,
      }),
    }
  },
})

/**
 * Everyone who chatted in a range, busiest first, with the settings that
 * shape what the coach does for them.
 */
export const people = internalQuery({
  args: range,
  handler: async (ctx, { start, end }) => {
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const byPerson = new Map<
      Id<'profiles'>,
      { messages: number; errors: number; first: number; last: number }
    >()
    for (const message of messages) {
      if (isWelcome(message)) {
        continue
      }
      const row = byPerson.get(message.profileId) ?? {
        messages: 0,
        errors: 0,
        first: message._creationTime,
        last: message._creationTime,
      }
      row.messages += message.role === 'user' ? 1 : 0
      row.errors += message.status === 'error' ? 1 : 0
      row.last = message._creationTime
      byPerson.set(message.profileId, row)
    }
    // Someone whose only messages are failed replies still chatted, but a
    // person who has not written anything has not.
    const busiest = [...byPerson]
      .filter(([, row]) => row.messages > 0)
      .toSorted((a, b) => b[1].messages - a[1].messages)
      .slice(0, MAX_PEOPLE)
    const rows = await Promise.all(
      busiest.map(async ([profileId, row]) => {
        const profile = await ctx.db.get(profileId)
        if (profile === null) {
          return null
        }
        return {
          person: profileId,
          messages: row.messages,
          replyErrors: row.errors,
          firstAt: iso(row.first),
          lastAt: iso(row.last),
          joinedAt: iso(profile._creationTime),
          onboarded: profile.onboardedAt !== undefined,
          goal: profile.goal ?? null,
          focus: profile.focus ?? [],
          activity: profile.activity ?? null,
          region: profile.region ?? null,
          energyUnit: profile.energyUnit,
          tracking: profile.tracking ?? null,
          appleHealth: profile.appleHealth === true,
        }
      }),
    )
    return {
      people: rows.filter((row) => row !== null),
      ...capped({ messages: messages.length }),
      ...(byPerson.size > MAX_PEOPLE
        ? {
            listed: `The ${MAX_PEOPLE} busiest of ${byPerson.size} people.`,
          }
        : {}),
    }
  },
})

function messageRow(message: Doc<'messages'>) {
  const saved = {
    food: message.logged?.length ?? 0,
    workouts: message.workouts?.length ?? 0,
    plans: message.plans?.length ?? 0,
    weighIns: message.weights?.length ?? 0,
  }
  return {
    person: message.profileId,
    at: iso(message._creationTime),
    day: message.day,
    role: message.role,
    text: message.text,
    ...(message.imageId === undefined ? {} : { photo: true }),
    ...(message.scan === undefined ? {} : { scan: message.scan }),
    ...(message.role === 'assistant'
      ? {
          status: message.status,
          model: message.model ?? null,
          costUsd: message.costUsd ?? null,
          saved,
          ...(message.heldBack === true ? { heldBack: true } : {}),
          ...(message.replies === undefined
            ? {}
            : { offered: message.replies }),
          ...(message.tells === undefined ? {} : { tells: message.tells }),
        }
      : {}),
  }
}

/**
 * Chat messages in a range, oldest first, for everyone or one person.
 * Pass the `next` of one page as `after` to get the one after it.
 */
export const messages = internalQuery({
  args: {
    ...range,
    person: v.optional(v.string()),
    after: v.optional(v.number()),
    limit: v.number(),
  },
  handler: async (ctx, { start, end, person, after, limit }) => {
    if (after !== undefined && (after < start || after >= end)) {
      throw new ConvexError('after must be the next value of a page')
    }
    const profileId = person === undefined ? null : await profileOf(ctx, person)
    const query =
      profileId === null
        ? ctx.db
            .query('messages')
            .withIndex('by_creation_time', (q) =>
              (after === undefined
                ? q.gte('_creationTime', start)
                : q.gt('_creationTime', after)
              ).lt('_creationTime', end),
            )
        : ctx.db.query('messages').withIndex('by_profile', (q) => {
            const theirs = q.eq('profileId', profileId)
            return (
              after === undefined
                ? theirs.gte('_creationTime', start)
                : theirs.gt('_creationTime', after)
            ).lt('_creationTime', end)
          })
    const page = await query.take(limit)
    const last = page.at(-1)
    return {
      messages: page.map(messageRow),
      next:
        page.length === limit && last !== undefined ? last._creationTime : null,
    }
  },
})

/** What the coach could not do, as filed with report_gap. */
export const gaps = internalQuery({
  args: range,
  handler: async (ctx, { start, end }) => {
    const rows = await ctx.db
      .query('gaps')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const list = rows.map((gap) => ({
      person: gap.profileId,
      at: iso(gap._creationTime),
      day: gap.day,
      kind: gap.kind,
      summary: gap.summary,
      want: gap.want,
    }))
    return { gaps: list, ...capped({ 'gap reports': rows.length }) }
  },
})

/**
 * Feedback from Profile. The reply address stays out: `canReply` says
 * whether there is one, and the email that went to the team has it.
 */
export const feedback = internalQuery({
  args: range,
  handler: async (ctx, { start, end }) => {
    const rows = await ctx.db
      .query('feedback')
      .withIndex('by_creation_time', (q) =>
        q.gte('_creationTime', start).lt('_creationTime', end),
      )
      .take(MAX_SCAN)
    const list = rows.map((row) => ({
      person: row.profileId,
      at: iso(row._creationTime),
      kind: row.kind,
      text: row.text,
      app: row.app ?? null,
      canReply: row.replyTo !== undefined,
    }))
    return { feedback: list, ...capped({ 'feedback reports': rows.length }) }
  },
})

/** Rows of each kind read for one day. Far past any real day's log. */
const DAY_LIMIT = 200

/** A note naming each part of a day's log that hit DAY_LIMIT. */
function dayCut(counts: Record<string, number>): { note?: string } {
  const full = Object.entries(counts)
    .filter(([, count]) => count >= DAY_LIMIT)
    .map(([name]) => name)
  return full.length === 0
    ? {}
    : { note: `Only the first ${DAY_LIMIT} ${full.join(', ')} were read.` }
}

/**
 * One person's log for one of their days, to set beside what they told
 * the coach. Apple Health and Garmin data stay out, since Garmin data was
 * shared with the coach alone: their daily figures, the workouts they
 * imported, and weigh-ins, which carry no mark of where they came from.
 */
export const day = internalQuery({
  args: { person: v.string(), day: v.string() },
  handler: async (ctx, args) => {
    const profileId = await profileOf(ctx, args.person)
    const entries = await ctx.db
      .query('entries')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', args.day),
      )
      .take(DAY_LIMIT)
    const workouts = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', args.day),
      )
      // Imported workouts are left out before the limit, so a day of them
      // cannot push out the ones the person logged.
      .filter((q) =>
        q.and(
          q.neq(q.field('fromHealth'), true),
          q.neq(q.field('fromGarmin'), true),
        ),
      )
      .take(DAY_LIMIT)
    const lifts = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', args.day),
      )
      .take(DAY_LIMIT)
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', args.day),
      )
      .take(DAY_LIMIT)
    const drinks = await ctx.db
      .query('drinks')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', args.day),
      )
      .take(DAY_LIMIT)
    return {
      person: profileId,
      day: args.day,
      food: entries.map((entry) => ({
        description: entry.description,
        energyKj: entry.energyKj,
        proteinG: entry.proteinG,
        source: entry.source,
        time: entry.time ?? null,
      })),
      workouts: workouts.map((workout) => ({
        description: workout.description,
        minutes: workout.minutes,
        energyKj: workout.energyKj,
      })),
      lifts: lifts.map((lift) => ({
        exercise: lift.exercise,
        weightKg: lift.weightKg,
        reps: lift.reps,
        ...(lift.setWeightsKg === undefined
          ? {}
          : { setWeightsKg: lift.setWeightsKg }),
        ...(lift.timed === true ? { repsAreSeconds: true } : {}),
      })),
      plans: plans.map((plan) => ({
        kind: plan.kind,
        title: plan.title,
        details: plan.details,
        done: plan.doneAt !== undefined,
      })),
      waterMl: drinks.reduce((total, drink) => total + drink.ml, 0),
      ...dayCut({
        'food entries': entries.length,
        workouts: workouts.length,
        lifts: lifts.length,
        plans: plans.length,
        drinks: drinks.length,
      }),
    }
  },
})

/** The audit trail: one row per admin tool call, written before it runs. */
export const record = internalMutation({
  args: {
    userId: v.string(),
    clientId: v.string(),
    tool: v.string(),
    args: v.string(),
  },
  handler: async (ctx, row) => {
    await ctx.db.insert('adminReads', row)
  },
})
