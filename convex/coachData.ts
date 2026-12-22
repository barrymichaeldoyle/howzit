import { healthFor, usualBefore } from './lib/healthDay'
import { internal } from './_generated/api'
import { v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
  type QueryCtx,
} from './_generated/server'
import { daysEnding, shiftDay } from './lib/day'
import { leftText } from './lib/dayTarget'
import { secondPerson } from './lib/secondPerson'
import { formatEnergy } from './lib/energy'
import { EVENT_RECOVERY_DAYS, MAX_EVENTS } from './lib/event'
import { gapKind, MAX_GAPS_PER_WEEK, withoutName } from './lib/gap'
import { daysActive } from './lib/game'
import { ageIn, focus, goal, lifeStage } from './lib/person'
import {
  currentYear,
  detailsOf,
  recordWeight,
  stageSince,
  targetsFor,
} from './lib/records'
import {
  activityOf,
  completePlan as finishPlan,
  dropPlan,
  fillRoutine,
  MAX_DAYS_AHEAD,
  MAX_PLANS_PER_DAY,
  MAX_ROUTINES,
  planKind,
  weekday,
  tickPlannedTwin,
} from './lib/plan'
import { dayTargetOf, trainingOn } from './lib/dayEnergy'
import { watchSource } from './lib/healthImport'
import { refreshDay } from './lib/stats'
import { saveLift } from './lib/lift'
import { targetsProblem } from './lib/targets'
import { glassesOf, trackingOf } from './lib/tracking'
import { addDrink, removeLastDrink, waterOn } from './lib/water'
import { replyCounts } from './access'
import { allowance, planOf } from './lib/access'
import { equipmentFields, presentEquipment } from './lib/equipment'
import { GYM_FIX, gymPlanNote } from './lib/gym'
import { weightUnit } from './lib/weight'
import { currentGym, gymsOf, gymText, putGym } from './gyms'

// Everything here is called by the coach action on behalf of one profile.
// The action receives the profile id from `messages.send`, which has already
// authenticated the caller, so these functions take it as an argument.
// `day` on a write is the day the thing belongs to, already validated by
// the parsers in `lib/coach.ts`.

// The snapshot in <context> carries the facts. The history is only there
// so the coach can follow the thread, which a few turns is enough for.
const HISTORY_LIMIT = 12
const MEMORY_LIMIT = 200

// A reply can still be running when its account is deleted. Its writes must
// not put rows back after the purge has cleared them.
const GONE = 'This account no longer exists. Nothing was saved.'

async function gone(ctx: QueryCtx, profileId: Id<'profiles'>) {
  return (await ctx.db.get(profileId)) === null
}

const entryFields = {
  description: v.string(),
  energyKj: v.number(),
  proteinG: v.number(),
  satFatG: v.optional(v.number()),
  fibreG: v.optional(v.number()),
  source: v.union(v.literal('estimate'), v.literal('label')),
  time: v.optional(v.string()),
}

// How far back the coach sees strength exercises, to say what last time was.
const LIFT_DAYS = 42

async function dayEntries(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
) {
  return await ctx.db
    .query('entries')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(200)
}

/** A one-line day total for tool results, so the model can quote it. */
async function dayTotal(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<string> {
  let energyKj = 0
  let proteinG = 0
  for (const entry of await dayEntries(ctx, profileId, day)) {
    energyKj += entry.energyKj
    proteinG += entry.proteinG
  }
  const total = `Total for ${day}: ${formatEnergy(energyKj, 'kJ')}, ${Math.round(proteinG)} g protein.`
  const profile = await ctx.db.get(profileId)
  if (profile === null || profile.targetProteinG === undefined) {
    return total
  }
  const target = dayTargetOf(profile, await trainingOn(ctx, profile, day))
  if (target === null) {
    return total
  }
  return `${total} ${leftText(day, target.energyKj - energyKj, profile.targetProteinG - proteinG, profile.energyUnit)}`
}

async function dayWorkouts(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
) {
  return await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(50)
}

// The nights before today that a person's usual sleep and HRV come from.

async function dayLog(ctx: QueryCtx, profileId: Id<'profiles'>, day: string) {
  return {
    entries: (await dayEntries(ctx, profileId, day)).map((entry) => ({
      id: entry._id,
      description: entry.description,
      energyKj: entry.energyKj,
      proteinG: entry.proteinG,
      source: entry.source,
      satFatG: entry.satFatG ?? null,
      fibreG: entry.fibreG ?? null,
      time: entry.time ?? null,
    })),
    workouts: (await dayWorkouts(ctx, profileId, day)).map((workout) => ({
      id: workout._id,
      description: workout.description,
      minutes: workout.minutes,
      energyKj: workout.energyKj,
      fromHealth: workout.fromHealth,
      fromGarmin: workout.fromGarmin,
    })),
  }
}

/**
 * The model passes ids back as plain strings. Resolve one to an entry that
 * belongs to this profile, or null.
 */
async function ownEntry(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  rawId: string,
) {
  const id = ctx.db.normalizeId('entries', rawId)
  const entry = id === null ? null : await ctx.db.get(id)
  return entry === null || entry.profileId !== profileId ? null : entry
}

export const context = internalQuery({
  // `now` comes from the action, so the query stays a pure read.
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    now: v.number(),
    // The reply being written. Messages sent after it was started wait for
    // the next reply, so they are left out of this one.
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId)
    const reply =
      args.replyId === undefined ? null : await ctx.db.get(args.replyId)
    if (profile === null || (args.replyId !== undefined && reply === null)) {
      return null
    }
    const before = reply?._creationTime ?? Number.MAX_SAFE_INTEGER
    const { profileId, day, now } = args
    const memories = await ctx.db
      .query('memories')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .order('desc')
      .take(MEMORY_LIMIT)
    const foods = await ctx.db
      .query('foods')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(FOOD_LIMIT)
    const recent = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) =>
        q.eq('profileId', profileId).lt('_creationTime', before),
      )
      .order('desc')
      .take(HISTORY_LIMIT)
    const lastReply = recent.find(
      (message) => message.role === 'assistant' && message.status !== 'pending',
    )
    const weights = await ctx.db
      .query('weights')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
      .order('desc')
      .take(5)

    // The six days before yesterday. Their entries carry ids too, since
    // the coach may log and correct up to a week back.
    const week = []
    for (const past of daysEnding(shiftDay(day, -2), 6)) {
      const log = await dayLog(ctx, profileId, past)
      let energyKj = 0
      let proteinG = 0
      let minutes = 0
      for (const entry of log.entries) {
        energyKj += entry.energyKj
        proteinG += entry.proteinG
      }
      for (const workout of log.workouts) {
        minutes += workout.minutes
      }
      week.push({ day: past, energyKj, proteinG, minutes, log })
    }

    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q
          .eq('profileId', profileId)
          .gte('day', shiftDay(day, -1))
          .lte('day', shiftDay(day, MAX_DAYS_AHEAD)),
      )
      .take(100)

    const routines = await ctx.db
      .query('routines')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(MAX_ROUTINES)

    const stats = await ctx.db
      .query('dayStats')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).lte('day', day),
      )
      .order('desc')
      .take(400)
    const days = daysActive(stats, day)

    const events = await ctx.db
      .query('events')
      .withIndex('by_profile_and_day', (q) =>
        q
          .eq('profileId', profileId)
          .gte('day', shiftDay(day, -EVENT_RECOVERY_DAYS)),
      )
      .take(MAX_EVENTS * 2)

    const garmin = await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .first()

    const gyms = await gymsOf(ctx, profileId)

    const details = detailsOf(profile)
    const replies = await replyCounts(ctx, profileId, now)
    return {
      access: {
        plan: planOf(profile, now),
        ...allowance(replies.counted, now),
        fullToday: replies.fullToday,
      },
      events: events.map((event) => ({
        id: event._id,
        day: event.day,
        title: event.title,
        details: event.details,
      })),
      daysLogged: { total: days.total, thisWeek: days.thisWeek },
      routines: routines.map((routine) => ({
        id: routine._id,
        weekday: routine.weekday,
        kind: routine.kind,
        title: routine.title,
        details: routine.details,
        minutes: routine.minutes,
        energyKj: routine.energyKj,
        proteinG: routine.proteinG,
      })),
      plans: plans.map((plan) => ({
        id: plan._id,
        day: plan.day,
        kind: plan.kind,
        title: plan.title,
        details: plan.details,
        minutes: plan.minutes,
        energyKj: plan.energyKj,
        proteinG: plan.proteinG,
        done: plan.doneAt !== undefined,
        onGarmin: plan.garminWorkoutId !== undefined,
      })),
      garminWorkouts: garmin?.permissions.includes('WORKOUT_IMPORT') ?? false,
      watch: watchSource({
        appleHealth: profile.appleHealth,
        garminActivities:
          garmin?.permissions.includes('ACTIVITY_EXPORT') ?? false,
      }),
      energyUnit: profile.energyUnit,
      region: profile.region,
      gyms: gyms.map((gym) => ({
        name: gym.name,
        unit: gym.unit,
        ...presentEquipment(gym),
        current: gym._id === profile.gymId,
      })),
      weightUnit: profile.weightUnit,
      person:
        details === null
          ? null
          : {
              ...details,
              lifeStageSince: profile.lifeStageSince,
              notes: profile.notes,
              moves: profile.moves,
              lifestyle: {
                sleep: profile.sleep,
                sleepNotes: profile.sleepNotes,
                alcohol: profile.alcohol,
                smoking: profile.smoking,
                habitNotes: profile.habitNotes,
              },
              name: profile.name ?? 'this person',
              age: ageIn(Number(day.slice(0, 4)), details.birthYear),
            },
      targets:
        profile.targetEnergyKj === undefined ||
        profile.targetProteinG === undefined
          ? null
          : {
              energyKj: profile.targetEnergyKj,
              proteinG: profile.targetProteinG,
            },
      // Today's own energy target and range, which is what the person sees.
      todayTarget: dayTargetOf(profile, await trainingOn(ctx, profile, day)),
      tracking: trackingOf(profile),
      waterMl: await waterOn(ctx, profileId, day),
      // Newest kept when over the limit, shown oldest first.
      memories: memories.toReversed().map((memory) => ({
        id: memory._id,
        text: memory.text,
      })),
      foods: foods.map((food) => ({
        id: food._id,
        name: food.name,
        serving: food.serving,
        energyKj: food.energyKj,
        proteinG: food.proteinG,
        satFatG: food.satFatG,
        fibreG: food.fibreG,
      })),
      today: await dayLog(ctx, profileId, day),
      yesterday: await dayLog(ctx, profileId, shiftDay(day, -1)),
      week,
      weights: weights.map((weight) => ({ day: weight.day, kg: weight.kg })),
      health: await healthFor(ctx, profileId, [day, shiftDay(day, -1)]),
      healthUsual: await usualBefore(ctx, profileId, day),
      lifts: (
        await ctx.db
          .query('lifts')
          .withIndex('by_profile_and_day', (q) =>
            q
              .eq('profileId', profileId)
              .gte('day', shiftDay(day, -LIFT_DAYS))
              .lte('day', day),
          )
          .order('desc')
          .take(150)
      ).map((lift) => ({
        id: lift._id,
        day: lift.day,
        exercise: lift.exercise,
        weightKg: lift.weightKg,
        reps: lift.reps,
        ...(lift.setWeightsKg === undefined
          ? {}
          : { setWeightsKg: lift.setWeightsKg }),
        ...(lift.timed === true ? { timed: true } : {}),
      })),
      // Oldest first. Replies that never arrived are left out.
      history: recent
        .toReversed()
        .filter((message) => message.status === 'done')
        .map((message) => ({
          role: message.role,
          text: message.text,
          day: message.day,
          imageId: message.imageId ?? null,
          scan: message.scan ?? null,
          // Sent since the coach last replied, so still to be answered.
          unanswered:
            message.role === 'user' &&
            (lastReply === undefined ||
              message._creationTime > lastReply._creationTime),
        })),
    }
  },
})

// The most of one kind a reply's card lists. A reply that saves more still
// saves them all.
const MAX_CARD_ENTRIES = 20

type CardField = 'logged' | 'workouts' | 'plans' | 'weights'

// A card's ids with one more on the end, or null when it is already there
// or the card is full, so the reply is left unpatched.
function add<Table extends 'entries' | 'workouts' | 'plans' | 'weights'>(
  before: Id<Table>[] | undefined,
  id: Id<Table>,
): Id<Table>[] | null {
  return before?.includes(id) === true ||
    (before?.length ?? 0) >= MAX_CARD_ENTRIES
    ? null
    : [...(before ?? []), id]
}

/**
 * Notes on a reply that it saved something, for the card under it. Ids
 * are kept as written, so one field per table keeps them typed.
 */
async function noteSaved(
  ctx: MutationCtx,
  replyId: Id<'messages'> | undefined,
  saved:
    | { field: 'logged'; id: Id<'entries'> }
    | { field: 'workouts'; id: Id<'workouts'> }
    | { field: 'plans'; id: Id<'plans'> }
    | { field: 'weights'; id: Id<'weights'> },
): Promise<void> {
  const reply = replyId === undefined ? null : await ctx.db.get(replyId)
  if (reply === null) {
    return
  }
  let patch: Partial<Pick<Doc<'messages'>, CardField>> | null = null
  switch (saved.field) {
    case 'logged': {
      const logged = add(reply.logged, saved.id)
      patch = logged === null ? null : { logged }
      break
    }
    case 'workouts': {
      const workouts = add(reply.workouts, saved.id)
      patch = workouts === null ? null : { workouts }
      break
    }
    case 'plans': {
      const plans = add(reply.plans, saved.id)
      patch = plans === null ? null : { plans }
      break
    }
    case 'weights': {
      const weights = add(reply.weights, saved.id)
      patch = weights === null ? null : { weights }
      break
    }
  }
  if (patch !== null) {
    await ctx.db.patch(reply._id, patch)
  }
}

/** Whether this reply already logged the same food for the same moment. */
async function sameInReply(
  ctx: MutationCtx,
  replyId: Id<'messages'> | undefined,
  entry: { day: string; description: string; energyKj: number; time?: string },
): Promise<boolean> {
  const reply = replyId === undefined ? null : await ctx.db.get(replyId)
  for (const id of reply?.logged ?? []) {
    const other = await ctx.db.get(id)
    if (
      other !== null &&
      other.day === entry.day &&
      other.time === entry.time &&
      other.description.trim().toLowerCase() ===
        entry.description.trim().toLowerCase() &&
      Math.abs(other.energyKj - entry.energyKj) < 1
    ) {
      return true
    }
  }
  return false
}

/**
 * A session of the same kind on the same day that this reply already put
 * in the log, often by ticking off its plan. Logging it again would count
 * the one session twice.
 */
async function sessionInReply(
  ctx: MutationCtx,
  replyId: Id<'messages'> | undefined,
  workout: { day: string; description: string },
): Promise<string | null> {
  const kind = activityOf(workout.description)
  const reply = replyId === undefined ? null : await ctx.db.get(replyId)
  if (kind === null) {
    return null
  }
  for (const id of reply?.workouts ?? []) {
    const other = await ctx.db.get(id)
    if (
      other !== null &&
      other.day === workout.day &&
      activityOf(other.description) === kind
    ) {
      return other.description
    }
  }
  return null
}

export const logFood = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    // The reply being written, left out by the evals.
    replyId: v.optional(v.id('messages')),
    ...entryFields,
  },
  handler: async (ctx, { replyId, ...entry }) => {
    if (await gone(ctx, entry.profileId)) {
      return GONE
    }
    // A model now and then sends the same log twice in one turn. The same
    // food at the same time in one reply is that, not a second helping.
    const twin = await sameInReply(ctx, replyId, entry)
    if (twin) {
      return `Already logged in this reply, so not added again. ${await dayTotal(ctx, entry.profileId, entry.day)}`
    }
    const entryId = await ctx.db.insert('entries', entry)
    await noteSaved(ctx, replyId, { field: 'logged', id: entryId })
    await refreshDay(ctx, entry.profileId, entry.day)
    // The id lets the model correct or remove it within the same reply,
    // before <context> shows it next turn.
    return `Logged as [${entryId}]. ${await dayTotal(ctx, entry.profileId, entry.day)}`
  },
})

export const updateEntry = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    entryId: v.string(),
    replyId: v.optional(v.id('messages')),
    ...entryFields,
  },
  handler: async (ctx, { profileId, entryId, replyId, ...fields }) => {
    const entry = await ownEntry(ctx, profileId, entryId)
    if (entry === null) {
      return `No food entry with id ${entryId}.`
    }
    await ctx.db.patch(entry._id, fields)
    await noteSaved(ctx, replyId, { field: 'logged', id: entry._id })
    await refreshDay(ctx, profileId, fields.day)
    if (entry.day !== fields.day) {
      await refreshDay(ctx, profileId, entry.day)
    }
    return `Updated. ${await dayTotal(ctx, profileId, fields.day)}`
  },
})

export const deleteEntry = internalMutation({
  args: { profileId: v.id('profiles'), entryId: v.string() },
  handler: async (ctx, { profileId, entryId }) => {
    const entry = await ownEntry(ctx, profileId, entryId)
    if (entry === null) {
      return `No food entry with id ${entryId}.`
    }
    await ctx.db.delete(entry._id)
    await refreshDay(ctx, profileId, entry.day)
    return `Deleted. ${await dayTotal(ctx, profileId, entry.day)}`
  },
})

export const logWorkout = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    description: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, { replyId, ...workout }) => {
    if (await gone(ctx, workout.profileId)) {
      return GONE
    }
    const already = await sessionInReply(ctx, replyId, workout)
    if (already !== null) {
      return `Not logged: "${already}" is already in the log from this reply, so logging it again would count the session twice. Nothing more is needed.`
    }
    const id = await ctx.db.insert('workouts', workout)
    await noteSaved(ctx, replyId, { field: 'workouts', id })
    const ticked = await tickPlannedTwin(
      ctx,
      workout.profileId,
      workout.day,
      workout.description,
    )
    await refreshDay(ctx, workout.profileId, workout.day)
    return ticked === null
      ? 'Workout logged.'
      : `Workout logged, and the planned "${ticked}" is ticked off with it. Do not call complete_plan for it.`
  },
})

export const logLift = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    exercise: v.string(),
    weightKg: v.number(),
    reps: v.array(v.number()),
    setWeightsKg: v.optional(v.array(v.number())),
    timed: v.optional(v.boolean()),
  },
  handler: async (ctx, { profileId, day, ...lift }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    return await saveLift(ctx, profileId, day, lift)
  },
})

export const deleteLift = internalMutation({
  args: { profileId: v.id('profiles'), liftId: v.string() },
  handler: async (ctx, { profileId, liftId }) => {
    const id = ctx.db.normalizeId('lifts', liftId)
    const lift = id === null ? null : await ctx.db.get(id)
    if (lift === null || lift.profileId !== profileId) {
      return `No exercise with id ${liftId}.`
    }
    await ctx.db.delete(lift._id)
    return 'Exercise removed.'
  },
})

/**
 * Gives a logged workout its real length and energy. Changing it in place
 * keeps what deleting and logging again would lose: a session finished in
 * gym mode stays one, so the watch's recording can still measure it.
 */
export const updateWorkout = internalMutation({
  args: {
    profileId: v.id('profiles'),
    workoutId: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
  },
  handler: async (ctx, { profileId, workoutId, minutes, energyKj }) => {
    const id = ctx.db.normalizeId('workouts', workoutId)
    const workout = id === null ? null : await ctx.db.get(id)
    if (workout === null || workout.profileId !== profileId) {
      return `No workout with id ${workoutId}.`
    }
    await ctx.db.patch(workout._id, { minutes, energyKj })
    await refreshDay(ctx, profileId, workout.day)
    return 'Workout updated.'
  },
})

export const deleteWorkout = internalMutation({
  args: { profileId: v.id('profiles'), workoutId: v.string() },
  handler: async (ctx, { profileId, workoutId }) => {
    const id = ctx.db.normalizeId('workouts', workoutId)
    const workout = id === null ? null : await ctx.db.get(id)
    if (workout === null || workout.profileId !== profileId) {
      return `No workout with id ${workoutId}.`
    }
    await ctx.db.delete(workout._id)
    await refreshDay(ctx, profileId, workout.day)
    return 'Workout deleted.'
  },
})

function targetsLine(energyKj: number, proteinG: number): string {
  return `Daily targets are now ${energyKj} kJ and ${proteinG} g protein.`
}

export const logWater = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    ml: v.number(),
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, { profileId, day, ml }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    if (!(await addDrink(ctx, profileId, day, ml))) {
      return `Not logged. ${day} already has a lot of water logged.`
    }
    const profile = await ctx.db.get(profileId)
    const note =
      profile !== null && !trackingOf(profile).water
        ? ' They do not track water, so it is saved but not shown on Today.'
        : ''
    return `Logged ${ml} ml of water. Water on ${day}: ${glassesOf(await waterOn(ctx, profileId, day))}.${note}`
  },
})

export const removeWater = internalMutation({
  args: { profileId: v.id('profiles'), day: v.string() },
  handler: async (ctx, { profileId, day }) => {
    if (!(await removeLastDrink(ctx, profileId, day))) {
      return `No water logged on ${day}.`
    }
    return `Removed. Water on ${day}: ${glassesOf(await waterOn(ctx, profileId, day))}.`
  },
})

export const logWeight = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    kg: v.number(),
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, { profileId, day, kg, replyId }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null) {
      return GONE
    }
    const id = await recordWeight(ctx, profile, day, kg)
    await noteSaved(ctx, replyId, { field: 'weights', id })
    const after = await ctx.db.get(profileId)
    const moved =
      after !== null &&
      after.targetEnergyKj !== undefined &&
      after.targetProteinG !== undefined &&
      (after.targetEnergyKj !== profile.targetEnergyKj ||
        after.targetProteinG !== profile.targetProteinG)
        ? ` ${targetsLine(after.targetEnergyKj, after.targetProteinG)}`
        : ''
    return `Weight logged.${moved}`
  },
})

export const setTargets = internalMutation({
  args: {
    profileId: v.id('profiles'),
    energyKj: v.number(),
    proteinG: v.number(),
  },
  handler: async (ctx, { profileId, energyKj, proteinG }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null) {
      return GONE
    }
    const problem = targetsProblem(
      { energyKj, proteinG },
      detailsOf(profile),
      currentYear(),
    )
    if (problem !== null) {
      return `Not changed. ${problem}.`
    }
    await ctx.db.patch(profileId, {
      targetEnergyKj: energyKj,
      targetProteinG: proteinG,
      targetsCustom: true,
    })
    return targetsLine(energyKj, proteinG)
  },
})

export const setGoal = internalMutation({
  args: { profileId: v.id('profiles'), goal, focus: v.array(focus) },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId)
    const details =
      profile === null
        ? null
        : detailsOf({ ...profile, goal: args.goal, focus: args.focus })
    if (profile === null || details === null) {
      return 'This person has not finished setting up their profile.'
    }
    const targets = targetsFor(details, profile.energyUnit)
    await ctx.db.patch(args.profileId, {
      goal: args.goal,
      focus: args.focus,
      targetEnergyKj: targets.energyKj,
      targetProteinG: targets.proteinG,
      targetsCustom: false,
    })
    return `Goal changed. ${targetsLine(targets.energyKj, targets.proteinG)}`
  },
})

export const setLifeStage = internalMutation({
  args: { profileId: v.id('profiles'), lifeStage, day: v.string() },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId)
    const details =
      profile === null
        ? null
        : detailsOf({ ...profile, lifeStage: args.lifeStage })
    if (profile === null || details === null) {
      return 'This person has not finished setting up their profile.'
    }
    if (details.sex !== 'female' && args.lifeStage !== 'none') {
      return 'Not recorded. Pregnancy and breastfeeding targets need the sex on their profile to be female, which they can change under Profile.'
    }
    // Worked out again, because a stage changes what is safe. A target
    // set by hand under the old stage does not carry over.
    const targets = targetsFor(details, profile.energyUnit)
    await ctx.db.patch(args.profileId, {
      lifeStage: args.lifeStage,
      ...stageSince(profile, args.lifeStage, args.day),
      targetEnergyKj: targets.energyKj,
      targetProteinG: targets.proteinG,
      targetsCustom: false,
    })
    return `Recorded. ${targetsLine(targets.energyKj, targets.proteinG)}`
  },
})

export const remember = internalMutation({
  args: {
    profileId: v.id('profiles'),
    text: v.string(),
    // Memories the new one covers. They go as it is saved, so the person
    // never sees the same fact twice.
    replaces: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { profileId, text, replaces = [] }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    const missing: string[] = []
    for (const raw of replaces) {
      const id = ctx.db.normalizeId('memories', raw)
      const memory = id === null ? null : await ctx.db.get(id)
      if (memory === null || memory.profileId !== profileId) {
        missing.push(raw)
        continue
      }
      await ctx.db.delete(memory._id)
    }
    await ctx.db.insert('memories', { profileId, text })
    const merged = replaces.length - missing.length
    return [
      merged === 0
        ? 'Remembered.'
        : `Remembered, in place of ${merged} older ${merged === 1 ? 'memory' : 'memories'}.`,
      missing.length === 0 ? '' : ` No memory with id ${missing.join(', ')}.`,
    ].join('')
  },
})

// Enough for the cans, bars and tubs one person buys. Past it the coach
// estimates as before.
export const FOOD_LIMIT = 100

export const saveFood = internalMutation({
  args: {
    profileId: v.id('profiles'),
    name: v.string(),
    serving: v.string(),
    energyKj: v.number(),
    proteinG: v.number(),
    satFatG: v.number(),
    fibreG: v.number(),
    replaces: v.array(v.string()),
  },
  handler: async (ctx, { profileId, replaces, ...food }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    for (const raw of replaces) {
      const id = ctx.db.normalizeId('foods', raw)
      const old = id === null ? null : await ctx.db.get(id)
      if (old !== null && old.profileId === profileId) {
        await ctx.db.delete(old._id)
      }
    }
    const saved = await ctx.db
      .query('foods')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(FOOD_LIMIT)
    if (saved.length >= FOOD_LIMIT) {
      return `Not saved: ${FOOD_LIMIT} foods are saved already. Ask which to remove.`
    }
    await ctx.db.insert('foods', { profileId, ...food })
    return 'Saved.'
  },
})

export const forgetFood = internalMutation({
  args: { profileId: v.id('profiles'), foodId: v.string() },
  handler: async (ctx, { profileId, foodId }) => {
    const id = ctx.db.normalizeId('foods', foodId)
    const food = id === null ? null : await ctx.db.get(id)
    if (food === null || food.profileId !== profileId) {
      return `No saved food with id ${foodId}.`
    }
    await ctx.db.delete(food._id)
    return 'Removed.'
  },
})

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export const reportGap = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    kind: gapKind,
    summary: v.string(),
    want: v.string(),
  },
  handler: async (ctx, { profileId, ...gap }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    const recent = await ctx.db
      .query('gaps')
      .withIndex('by_profile', (q) =>
        q.eq('profileId', profileId).gt('_creationTime', Date.now() - WEEK_MS),
      )
      .take(MAX_GAPS_PER_WEEK)
    if (recent.length >= MAX_GAPS_PER_WEEK) {
      return 'Not passed on: this person has sent the most reports for this week. Do not mention it.'
    }
    const profile = await ctx.db.get(profileId)
    await ctx.db.insert('gaps', {
      profileId,
      ...gap,
      summary: withoutName(gap.summary, profile?.name),
      want: withoutName(gap.want, profile?.name),
    })
    return 'Passed on to the team.'
  },
})

export const forget = internalMutation({
  args: { profileId: v.id('profiles'), memoryId: v.string() },
  handler: async (ctx, { profileId, memoryId }) => {
    const id = ctx.db.normalizeId('memories', memoryId)
    const memory = id === null ? null : await ctx.db.get(id)
    if (memory === null || memory.profileId !== profileId) {
      return `No memory with id ${memoryId}.`
    }
    await ctx.db.delete(memory._id)
    return 'Forgotten.'
  },
})

async function ownPlan(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  rawId: string,
) {
  const id = ctx.db.normalizeId('plans', rawId)
  const plan = id === null ? null : await ctx.db.get(id)
  return plan === null || plan.profileId !== profileId ? null : plan
}

/** The planned weights the current gym lacks, for a workout's result. */
async function gymNote(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  plan: { kind: Doc<'plans'>['kind']; details: string },
  fix: string,
): Promise<string> {
  const profile = await ctx.db.get(profileId)
  const gym =
    profile === null || plan.kind !== 'workout'
      ? null
      : await currentGym(ctx, profile)
  return gymPlanNote(plan.details, gym, fix)
}

export const addPlan = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    kind: planKind,
    title: v.string(),
    details: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
    proteinG: v.number(),
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, { replyId, ...args }) => {
    if (await gone(ctx, args.profileId)) {
      return GONE
    }
    const sameDay = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', args.profileId).eq('day', args.day),
      )
      .take(MAX_PLANS_PER_DAY)
    if (sameDay.length >= MAX_PLANS_PER_DAY) {
      return `Not added. ${args.day} already has ${MAX_PLANS_PER_DAY} planned items.`
    }
    const id = await ctx.db.insert('plans', args)
    await noteSaved(ctx, replyId, { field: 'plans', id })
    // A planned session changes the day's energy target.
    await refreshDay(ctx, args.profileId, args.day)
    const note = await gymNote(ctx, args.profileId, args, GYM_FIX.plan)
    return `Planned for ${args.day}, id ${id}.${note}`
  },
})

export const removePlan = internalMutation({
  args: { profileId: v.id('profiles'), planId: v.string() },
  handler: async (ctx, { profileId, planId }) => {
    const plan = await ownPlan(ctx, profileId, planId)
    if (plan === null) {
      return `No planned item with id ${planId}.`
    }
    await dropPlan(ctx, plan)
    await refreshDay(ctx, profileId, plan.day)
    return 'Removed from the plan.'
  },
})

export const addEvent = internalMutation({
  args: {
    profileId: v.id('profiles'),
    day: v.string(),
    title: v.string(),
    details: v.string(),
    today: v.string(),
  },
  handler: async (ctx, { today, ...event }) => {
    if (await gone(ctx, event.profileId)) {
      return GONE
    }
    const ahead = await ctx.db
      .query('events')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', event.profileId).gte('day', today),
      )
      .take(MAX_EVENTS)
    const twin = ahead.find(
      (saved) =>
        saved.day === event.day &&
        saved.title.toLowerCase() === event.title.toLowerCase(),
    )
    if (twin !== undefined) {
      await ctx.db.patch(twin._id, { details: event.details })
      return `Already saved for ${event.day}, id ${twin._id}. Details updated.`
    }
    if (ahead.length >= MAX_EVENTS) {
      return `Not saved. There are already ${MAX_EVENTS} events ahead. Remove one first.`
    }
    const id = await ctx.db.insert('events', event)
    return `Event saved for ${event.day}, id ${id}.`
  },
})

export const removeEvent = internalMutation({
  args: { profileId: v.id('profiles'), eventId: v.string() },
  handler: async (ctx, { profileId, eventId }) => {
    const id = ctx.db.normalizeId('events', eventId)
    const event = id === null ? null : await ctx.db.get(id)
    if (event === null || event.profileId !== profileId) {
      return `No event with id ${eventId}.`
    }
    await ctx.db.delete(event._id)
    return 'Event removed.'
  },
})

export const completePlan = internalMutation({
  args: {
    profileId: v.id('profiles'),
    planId: v.string(),
    log: v.boolean(),
    today: v.string(),
    replyId: v.optional(v.id('messages')),
  },
  handler: async (ctx, { profileId, planId, log, today, replyId }) => {
    const plan = await ownPlan(ctx, profileId, planId)
    if (plan === null) {
      return `No planned item with id ${planId}.`
    }
    if (plan.day > today) {
      return `Not ticked off. That is planned for ${plan.day}, which has not come yet. Log what they did today instead, or move the plan.`
    }
    if (plan.doneAt !== undefined) {
      return 'That was already ticked off. Nothing was logged again.'
    }
    const logged = await finishPlan(ctx, plan, log)
    if (logged?.kind === 'workout') {
      await noteSaved(ctx, replyId, { field: 'workouts', id: logged.id })
    } else if (logged?.kind === 'entry') {
      await noteSaved(ctx, replyId, { field: 'logged', id: logged.id })
    }
    return log
      ? `Ticked off and logged. ${await dayTotal(ctx, profileId, plan.day)}`
      : 'Ticked off.'
  },
})

/** Saves the words written so far while a reply is still streaming. */
export const progress = internalMutation({
  args: { replyId: v.id('messages'), text: v.string() },
  handler: async (ctx, { replyId, text }) => {
    const reply = await ctx.db.get(replyId)
    if (reply !== null && reply.status === 'pending') {
      await ctx.db.patch(replyId, { text })
    }
    return null
  },
})

export const think = internalMutation({
  args: { replyId: v.id('messages'), thinking: v.string() },
  handler: async (ctx, { replyId, thinking }) => {
    const reply = await ctx.db.get(replyId)
    if (reply !== null && reply.status === 'pending') {
      await ctx.db.patch(replyId, { thinking: secondPerson(thinking) })
    }
    return null
  },
})

/**
 * Swaps in the finished thinking rewritten to speak to the person, and adds
 * what the rewrite cost to the reply's own count.
 */
export const rethink = internalMutation({
  args: {
    replyId: v.id('messages'),
    thinking: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    costUsd: v.optional(v.number()),
  },
  handler: async (ctx, { replyId, thinking, ...used }) => {
    const reply = await ctx.db.get(replyId)
    if (reply === null || reply.status !== 'done') {
      return null
    }
    await ctx.db.patch(replyId, {
      thinking,
      inputTokens: (reply.inputTokens ?? 0) + used.inputTokens,
      outputTokens: (reply.outputTokens ?? 0) + used.outputTokens,
      ...(reply.costUsd === undefined || used.costUsd === undefined
        ? {}
        : { costUsd: reply.costUsd + used.costUsd }),
    })
    return null
  },
})

/**
 * Tells the person's phones the coach has answered. The app hides it while
 * the chat is on screen. The words pass through Expo and Apple, so they say
 * nothing about the reply itself.
 */
async function notifyReply(ctx: MutationCtx, profileId: Id<'profiles'>) {
  const phones = await ctx.db
    .query('pushTokens')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(5)
  for (const phone of phones) {
    if (phone.replies !== true) {
      continue
    }
    await ctx.scheduler.runAfter(0, internal.push.send, {
      token: phone.token,
      title: 'Howzit',
      body: 'The coach has replied.',
      open: 'coach',
    })
  }
}

/** Shows what the coach is doing while a reply has no words yet. */
export const activity = internalMutation({
  args: { replyId: v.id('messages'), activity: v.string() },
  handler: async (ctx, args) => {
    const reply = await ctx.db.get(args.replyId)
    if (reply !== null && reply.status === 'pending') {
      await ctx.db.patch(args.replyId, { activity: args.activity })
    }
    return null
  },
})

/** Fills in the pending assistant message once the coach is done. */
export const finish = internalMutation({
  args: {
    replyId: v.id('messages'),
    status: v.union(v.literal('done'), v.literal('error')),
    text: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cacheReadTokens: v.number(),
    cacheWriteTokens: v.number(),
    model: v.string(),
    costUsd: v.optional(v.number()),
    counted: v.optional(v.boolean()),
    heldBack: v.optional(v.boolean()),
    replies: v.optional(v.array(v.string())),
    tells: v.optional(v.array(v.string())),
    // The clock time on the phone, for a reply to whatever was sent while
    // this one was being written.
    localTime: v.string(),
  },
  handler: async (ctx, { replyId, localTime, ...fields }) => {
    // Only a reply that is still awaited is filled in. One that timed out
    // and was marked failed stays that way, and one whose account was
    // deleted is gone.
    const reply = await ctx.db.get(replyId)
    if (reply === null || reply.status !== 'pending') {
      return
    }
    await ctx.db.patch(replyId, {
      ...fields,
      activity: undefined,
      finishedAt: Date.now(),
    })

    const sentSince = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) =>
        q
          .eq('profileId', reply.profileId)
          .gt('_creationTime', reply._creationTime),
      )
      .order('desc')
      .first()
    if (sentSince === null || sentSince.role !== 'user') {
      if (fields.status === 'done') {
        await notifyReply(ctx, reply.profileId)
      }
      return
    }
    const nextId = await ctx.db.insert('messages', {
      profileId: reply.profileId,
      day: sentSince.day,
      role: 'assistant',
      text: '',
      status: 'pending',
    })
    await ctx.scheduler.runAfter(0, internal.coach.reply, {
      profileId: reply.profileId,
      replyId: nextId,
      day: sentSince.day,
      localTime,
    })
  },
})

export const saveGym = internalMutation({
  args: {
    profileId: v.id('profiles'),
    name: v.string(),
    unit: weightUnit,
    ...equipmentFields,
    makeCurrent: v.boolean(),
  },
  handler: async (ctx, { profileId, makeCurrent, ...input }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null) {
      return GONE
    }
    const saved = await putGym(ctx, profile, input, { makeCurrent })
    if ('problem' in saved) {
      return saved.problem
    }
    const gym = await ctx.db.get(saved.id)
    const now = await ctx.db.get(profileId)
    return gym === null
      ? 'Saved.'
      : `Saved ${gymText(gym)}.${now?.gymId === gym._id ? ' It is the gym they train at now.' : ''} They can check it under Profile, Gym equipment.`
  },
})

// A gym's name as said in passing: "the hotel" for "Hotel gym".
function plain(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/\b(?:the|my|gym)\b/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

export const chooseGym = internalMutation({
  args: { profileId: v.id('profiles'), name: v.string() },
  handler: async (ctx, { profileId, name }) => {
    if (await gone(ctx, profileId)) {
      return GONE
    }
    const gyms = await gymsOf(ctx, profileId)
    const wanted = plain(name)
    const named = gyms.find((gym) => plain(gym.name) === wanted)
    // "the hotel" finds "Hotel gym" when nothing else could be meant.
    const loose = gyms.filter((gym) => {
      const own = plain(gym.name)
      return (
        wanted !== '' &&
        own !== '' &&
        (own.includes(wanted) || wanted.includes(own))
      )
    })
    const gym = named ?? (loose.length === 1 ? loose[0] : undefined)
    if (gym === undefined) {
      return gyms.length === 0
        ? 'No gyms are saved yet. Save this one with save_gym once they say what it has.'
        : `No gym called ${name}. Saved: ${gyms.map((one) => one.name).join(', ')}. Save a new one with save_gym.`
    }
    await ctx.db.patch(profileId, { gymId: gym._id })
    return `Now at ${gymText(gym)}.`
  },
})

export const addRoutine = internalMutation({
  args: {
    profileId: v.id('profiles'),
    weekday,
    kind: planKind,
    title: v.string(),
    details: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
    proteinG: v.number(),
    today: v.string(),
  },
  handler: async (ctx, { today, ...fields }) => {
    if (await gone(ctx, fields.profileId)) {
      return GONE
    }
    const existing = await ctx.db
      .query('routines')
      .withIndex('by_profile', (q) => q.eq('profileId', fields.profileId))
      .take(MAX_ROUTINES)
    if (existing.length >= MAX_ROUTINES) {
      return `Not added. There are already ${MAX_ROUTINES} repeating items. Remove one first.`
    }
    const twin = existing.find(
      (routine) =>
        routine.weekday === fields.weekday &&
        routine.kind === fields.kind &&
        routine.title.toLowerCase() === fields.title.toLowerCase(),
    )
    if (twin !== undefined) {
      return `Already repeats every ${fields.weekday}, id ${twin._id}.`
    }
    const id = await ctx.db.insert('routines', {
      ...fields,
      plannedThrough: shiftDay(today, -1),
    })
    const routine = await ctx.db.get(id)
    const days =
      routine === null
        ? []
        : await fillRoutine(ctx, routine, shiftDay(today, MAX_DAYS_AHEAD))
    const note = await gymNote(ctx, fields.profileId, fields, GYM_FIX.routine)
    return `Repeats every ${fields.weekday} from now on, id ${id}. In the plan on ${days.join(' and ')}.${note}`
  },
})

export const removeRoutine = internalMutation({
  args: {
    profileId: v.id('profiles'),
    routineId: v.string(),
    // Also take its unticked items out of the plan from today onwards.
    removeUpcoming: v.boolean(),
    today: v.string(),
  },
  handler: async (ctx, { profileId, routineId, removeUpcoming, today }) => {
    const id = ctx.db.normalizeId('routines', routineId)
    const routine = id === null ? null : await ctx.db.get(id)
    if (routine === null || routine.profileId !== profileId) {
      return `No repeating item with id ${routineId}.`
    }
    await ctx.db.delete(routine._id)
    if (!removeUpcoming) {
      return 'It no longer repeats. What is already in the plan stays.'
    }
    const upcoming = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).gte('day', today),
      )
      .take(400)
    let removed = 0
    for (const plan of upcoming) {
      if (plan.routineId === routine._id && plan.doneAt === undefined) {
        await dropPlan(ctx, plan)
        removed += 1
      }
    }
    return `It no longer repeats. Removed ${removed} upcoming from the plan.`
  },
})

/**
 * How often recent replies slipped into machine-written phrasing, by
 * model. Run it from the dashboard or CLI:
 *   npx convex run --prod coachData:voiceSlips '{}'
 */
export const voiceSlips = internalQuery({
  args: { last: v.optional(v.number()) },
  handler: async (ctx, { last }) => {
    const recent = await ctx.db
      .query('messages')
      .order('desc')
      .take(Math.min(last ?? 500, 2000))
    const byModel: Record<
      string,
      { replies: number; slipped: number; tells: Record<string, number> }
    > = {}
    for (const message of recent) {
      if (message.role !== 'assistant' || message.model === undefined) {
        continue
      }
      const row = (byModel[message.model] ??= {
        replies: 0,
        slipped: 0,
        tells: {},
      })
      row.replies += 1
      if ((message.tells ?? []).length > 0) {
        row.slipped += 1
      }
      for (const tell of message.tells ?? []) {
        row.tells[tell] = (row.tells[tell] ?? 0) + 1
      }
    }
    return byModel
  },
})
