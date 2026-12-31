import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { aiAnswer } from './lib/consent'
import { isCurrentDay, isDay } from './lib/day'
import { rangeText } from './lib/dayTarget'
import { energyUnit } from './lib/energy'
import { weightUnit } from './lib/weight'
import { welcomeText } from './lib/greeting'
import {
  activity,
  aimOf,
  detailsProblem,
  focus,
  FOCUSES,
  goal,
  lifeStage,
  lifestyle,
  type Lifestyle,
  isClockTime,
  later,
  type Later,
  LIMITS,
  reminders,
  sex,
  STAGE_TEXT,
  type LifeStage,
} from './lib/person'
import {
  currentYear,
  detailsOf,
  recordWeight,
  stageSince,
  targetsFor,
} from './lib/records'
import { isUtcOffset } from './lib/push'
import { isRegion } from './lib/region'
import { refreshDay } from './lib/stats'
import { averageRange, proteinRange, targetsProblem } from './lib/targets'
import { STARTING, tracking } from './lib/tracking'

const detailsArgs = {
  // Never required: Apple and Google already gave it, or chose not to.
  name: v.optional(v.string()),
  sex,
  birthYear: v.number(),
  heightCm: v.number(),
  weightKg: v.number(),
  activity,
  goal,
  // Left out by app versions from before the goal question was split.
  focus: v.optional(v.array(focus)),
  lifeStage,
}

/** A name to store, or undefined when there is none. */
function cleanName(raw: string | undefined): string | undefined {
  const name = (raw ?? '').trim()
  if (name.length > LIMITS.name.max) {
    throw new ConvexError(`Keep your name under ${LIMITS.name.max} characters`)
  }
  return name === '' ? undefined : name
}

function checkDetails(args: {
  sex: 'female' | 'male' | 'unspecified'
  birthYear: number
  heightCm: number
  weightKg: number
  activity: 'sedentary' | 'light' | 'moderate' | 'active'
  goal: 'lose' | 'maintain' | 'gain' | 'train'
  focus?: ('muscle' | 'event')[]
  lifeStage: LifeStage
}) {
  const details = {
    sex: args.sex,
    birthYear: args.birthYear,
    heightCm: args.heightCm,
    weightKg: args.weightKg,
    activity: args.activity,
    goal: args.goal,
    // In a fixed order and without repeats. Undefined clears a stored
    // focus, so an older app's answer is read the way it meant it.
    focus:
      args.focus === undefined
        ? undefined
        : FOCUSES.filter((one) => args.focus?.includes(one)),
    // Only asked of women, so anything else is stored as none.
    lifeStage: args.sex === 'female' ? args.lifeStage : ('none' as const),
  }
  const problem = detailsProblem(details, new Date().getUTCFullYear())
  if (problem !== null) {
    throw new ConvexError(problem)
  }
  return details
}

export const me = query({
  args: {},
  handler: async (ctx) => {
    return await findProfile(ctx)
  },
})

/**
 * The caller's average energy target as a range, or null before targets
 * are set. Each day's own range sits above or below it with training.
 */
export const energyRange = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null || profile.targetEnergyKj === undefined) {
      return null
    }
    return averageRange(
      profile.targetEnergyKj,
      profile.energyUnit,
      detailsOf(profile),
      currentYear(),
    )
  },
})

/** Creates the caller's profile on first sign-in. Safe to call repeatedly. */
export const ensure = mutation({
  // Optional because builds before it send nothing.
  args: {
    utcOffsetMinutes: v.optional(v.number()),
    region: v.optional(v.string()),
    // Sent by apps that ask before the coach's model sees anything.
    asksAiConsent: v.optional(v.boolean()),
  },
  handler: async (ctx, { utcOffsetMinutes, region, asksAiConsent }) => {
    const profile = await requireProfile(ctx)
    if (asksAiConsent === true && profile.aiConsent === undefined) {
      await ctx.db.patch(profile._id, {
        aiConsent: { answer: 'asked', at: Date.now() },
      })
    }
    const patch: { utcOffsetMinutes?: number; region?: string } = {}
    if (
      utcOffsetMinutes !== undefined &&
      isUtcOffset(utcOffsetMinutes) &&
      utcOffsetMinutes !== profile.utcOffsetMinutes
    ) {
      patch.utcOffsetMinutes = utcOffsetMinutes
    }
    if (region !== undefined && isRegion(region) && region !== profile.region) {
      patch.region = region
    }
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(profile._id, patch)
    }
    return profile._id
  },
})

/** Saves whether the coach's model may be sent this person's data. */
export const answerAiConsent = mutation({
  args: { answer: aiAnswer },
  returns: v.null(),
  handler: async (ctx, { answer }) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, {
      aiConsent: { answer, at: Date.now() },
    })
    return null
  },
})

export const setEnergyUnit = mutation({
  args: { energyUnit },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { energyUnit: args.energyUnit })
    // Worked-out targets are round numbers in the unit shown, so they are
    // worked out again. Ones set by hand are left alone.
    const details = detailsOf(profile)
    if (details !== null && profile.targetsCustom !== true) {
      const targets = targetsFor(details, args.energyUnit)
      await ctx.db.patch(profile._id, {
        targetEnergyKj: targets.energyKj,
        targetProteinG: targets.proteinG,
      })
    }
  },
})

/** Which finer figures show on Today, past energy and protein. */
export const setTracking = mutation({
  args: { tracking },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { tracking: args.tracking })
  },
})

export const setWeightUnit = mutation({
  args: { weightUnit },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { weightUnit: args.weightUnit })
  },
})

/**
 * Saves the answers from onboarding, sets starting targets and opens the
 * conversation with a greeting from the coach.
 */
/** Free text from the person, trimmed and within the limit. */
function cleanNotes(raw: string | undefined): string {
  const notes = (raw ?? '').trim()
  if (notes.length > LIMITS.notes.max) {
    throw new ConvexError(
      `Keep your notes under ${LIMITS.notes.max} characters`,
    )
  }
  return notes
}

/** Fields to patch, where an empty text removes the field. */
function kept(texts: { notes?: string; moves?: string }) {
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]) => [
      key,
      text === '' ? undefined : text,
    ]),
  ) as { notes?: string | undefined; moves?: string | undefined }
}

/** Notes on a lifestyle answer, cleaned, and absent when empty. */
function lifestyleNotes(raw: string | undefined) {
  const notes = cleanNotes(raw)
  return notes === '' ? undefined : notes
}

/**
 * The sleep and habit answers as a patch. A missing answer clears the
 * field, so sending the whole set replaces what was there.
 */
function lifestylePatch(life: Lifestyle | undefined) {
  if (life === undefined) {
    return {}
  }
  return {
    sleep: life.sleep,
    sleepNotes: lifestyleNotes(life.sleepNotes),
    alcohol: life.alcohol,
    smoking: life.smoking,
    habitNotes: lifestyleNotes(life.habitNotes),
    // Skipping every question still counts as having been asked.
    lifestyleAsked: true,
  }
}

/**
 * Today's pointer at the sleep and habit questions was used or waved off.
 * Kept for builds from before `laterQuestion` replaced that card.
 */
export const dismissLifestylePrompt = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { lifestyleAsked: true })
  },
})

/** What they wrote about a life stage, trimmed. Empty with no stage. */
function cleanStageNotes(stage: LifeStage, raw: string | undefined): string {
  const notes = stage === 'none' ? '' : (raw ?? '').trim()
  if (notes.length > LIMITS.notes.max) {
    throw new ConvexError(
      `Keep your notes under ${LIMITS.notes.max} characters`,
    )
  }
  return notes
}

// Dated, because how long ago a birth was is most of what it means.
function stageMemory(
  day: string,
  stage: Exclude<LifeStage, 'none'>,
  when: string,
  notes: string,
): string {
  return `Told me on ${day}, when ${when} as ${STAGE_TEXT[stage]}: ${notes}`
}

export const completeOnboarding = mutation({
  args: {
    ...detailsArgs,
    energyUnit,
    // Left out by app versions from before it was saved.
    weightUnit: v.optional(weightUnit),
    // Free text: allergies, conditions, foods to avoid.
    notes: v.string(),
    // Free text about a pregnancy, birth or breastfeeding. Also a memory.
    stageNotes: v.optional(v.string()),
    // How they like to exercise and what they have to do it with.
    moves: v.optional(v.string()),
    // What they eat most days, in their own words. Kept as a memory.
    usual: v.optional(v.string()),
    // Left out by app versions from before these were asked.
    lifestyle: v.optional(lifestyle),
    // What to see past energy and protein. Left out by app versions from
    // before it was asked, which then start with neither.
    tracking: v.optional(tracking),
    day: v.string(),
    // Whether it is evening on the person's clock, which the server cannot
    // know. The coach then opens with tomorrow.
    evening: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!isDay(args.day) || !isCurrentDay(args.day, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const name = cleanName(args.name)
    const details = checkDetails(args)
    const notes = cleanNotes(args.notes)
    const stageNotes = cleanStageNotes(details.lifeStage, args.stageNotes)
    const moves = cleanNotes(args.moves)
    const usual = cleanNotes(args.usual)
    const profile = await requireProfile(ctx)
    if (profile.onboardedAt !== undefined) {
      throw new ConvexError('You have already set up your profile')
    }

    const targets = targetsFor(details, args.energyUnit)
    await ctx.db.patch(profile._id, {
      ...details,
      ...stageSince(profile, details.lifeStage, args.day),
      name,
      ...kept({ notes, moves }),
      ...lifestylePatch(args.lifestyle),
      energyUnit: args.energyUnit,
      ...(args.weightUnit === undefined ? {} : { weightUnit: args.weightUnit }),
      targetEnergyKj: targets.energyKj,
      targetProteinG: targets.proteinG,
      tracking: args.tracking ?? STARTING,
      onboardedAt: Date.now(),
      // Builds that asked it at sign-up do not ask it again on Today.
      ...(usual === '' ? {} : { laterAsked: ['usual' as const] }),
    })
    await ctx.db.insert('weights', {
      profileId: profile._id,
      day: args.day,
      kg: details.weightKg,
    })
    await refreshDay(ctx, profile._id, args.day)
    if (details.lifeStage !== 'none' && stageNotes !== '') {
      await ctx.db.insert('memories', {
        profileId: profile._id,
        text: stageMemory(
          args.day,
          details.lifeStage,
          'signing up',
          stageNotes,
        ),
      })
    }
    if (usual !== '') {
      await ctx.db.insert('memories', {
        profileId: profile._id,
        text: `What they usually eat, in their words when signing up: ${usual}`,
      })
    }
    await ctx.db.insert('messages', {
      profileId: profile._id,
      day: args.day,
      role: 'assistant',
      status: 'done',
      text: welcomeText({
        name,
        energy: rangeText(
          averageRange(
            targets.energyKj,
            args.energyUnit,
            details,
            currentYear(),
          ),
          args.energyUnit,
        ),
        protein: proteinRange(targets.proteinG),
        evening: args.evening === true,
        event: aimOf(details).event,
        usual: usual !== '',
      }),
    })
  },
})

/**
 * Saves the answer to one of Today's questions, see `laterQuestion`. An
 * empty answer is a skip, and either way the question is not asked again.
 * Only the fields of that question change. One question a day is enough.
 */
export const answerLater = mutation({
  args: {
    question: later,
    lifestyle: v.optional(lifestyle),
    text: v.optional(v.string()),
    // The person's today. The next question waits until the day after.
    // Optional so a missing one only skips the wait.
    day: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const text = cleanNotes(args.text)
    const life = args.lifestyle ?? {}
    const own = (raw: string | undefined) => {
      const notes = cleanNotes(raw)
      return notes === '' ? undefined : notes
    }
    const patch =
      args.question === 'sleep'
        ? {
            sleep: life.sleep,
            sleepNotes:
              life.sleep === undefined || life.sleep === 'fine'
                ? undefined
                : own(life.sleepNotes),
          }
        : args.question === 'habits'
          ? {
              alcohol: life.alcohol,
              smoking: life.smoking,
              habitNotes: own(life.habitNotes),
            }
          : args.question === 'moves'
            ? { moves: text === '' ? undefined : text }
            : {}
    if (args.question === 'usual' && text !== '') {
      await ctx.db.insert('memories', {
        profileId: profile._id,
        text: `What they usually eat, in their own words: ${text}`,
      })
    }
    const asked: Later[] = profile.laterAsked ?? []
    await ctx.db.patch(profile._id, {
      ...patch,
      laterAsked: asked.includes(args.question)
        ? asked
        : [...asked, args.question],
      ...(args.day !== undefined && isDay(args.day)
        ? { laterSnoozed: args.day }
        : {}),
    })
  },
})

/** "Not now" on Today's question: none is asked again until tomorrow. */
export const snoozeLater = mutation({
  args: { day: v.string() },
  handler: async (ctx, args) => {
    if (!isDay(args.day)) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { laterSnoozed: args.day })
  },
})

/**
 * Edits the answers given at onboarding. A changed weight is also stored as
 * a weigh-in for `day`.
 */
export const updateDetails = mutation({
  // The free-text fields are optional so builds from before them still
  // save. Left out means unchanged. Empty means cleared.
  args: {
    ...detailsArgs,
    day: v.string(),
    stageNotes: v.optional(v.string()),
    notes: v.optional(v.string()),
    moves: v.optional(v.string()),
    lifestyle: v.optional(lifestyle),
  },
  handler: async (ctx, args) => {
    if (!isDay(args.day) || !isCurrentDay(args.day, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const name = cleanName(args.name)
    const details = checkDetails(args)
    const stageNotes = cleanStageNotes(details.lifeStage, args.stageNotes)
    const profile = await requireProfile(ctx)
    if (profile.onboardedAt === undefined) {
      throw new ConvexError('Finish setting up your profile first')
    }
    await ctx.db.patch(profile._id, {
      ...details,
      ...stageSince(profile, details.lifeStage, args.day),
      ...(args.name === undefined ? {} : { name }),
      ...kept({
        ...(args.notes === undefined ? {} : { notes: cleanNotes(args.notes) }),
        ...(args.moves === undefined ? {} : { moves: cleanNotes(args.moves) }),
      }),
      ...lifestylePatch(args.lifestyle),
    })
    // Hand-set targets survive an edit only while they still clear the
    // safety floor for the new details. Becoming pregnant, say, must not
    // leave an old deficit in force.
    const keepCustom =
      profile.targetsCustom === true &&
      profile.targetEnergyKj !== undefined &&
      profile.targetProteinG !== undefined &&
      targetsProblem(
        {
          energyKj: profile.targetEnergyKj,
          proteinG: profile.targetProteinG,
        },
        details,
        currentYear(),
      ) === null
    if (!keepCustom) {
      const targets = targetsFor(details, profile.energyUnit)
      await ctx.db.patch(profile._id, {
        targetEnergyKj: targets.energyKj,
        targetProteinG: targets.proteinG,
        targetsCustom: false,
      })
    }
    if (details.lifeStage !== 'none' && stageNotes !== '') {
      await ctx.db.insert('memories', {
        profileId: profile._id,
        text: stageMemory(
          args.day,
          details.lifeStage,
          'updating their details',
          stageNotes,
        ),
      })
    }
    if (details.weightKg !== profile.weightKg) {
      // Read back, so the weigh-in works from the details just saved.
      const saved = await ctx.db.get(profile._id)
      if (saved !== null) {
        await recordWeight(ctx, saved, args.day, details.weightKg)
      }
    }
  },
})

/** Sets daily targets by hand. They then stop following weigh-ins. */
export const setTargets = mutation({
  args: { energyKj: v.number(), proteinG: v.number() },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const problem = targetsProblem(args, detailsOf(profile), currentYear())
    if (problem !== null) {
      throw new ConvexError(problem)
    }
    await ctx.db.patch(profile._id, {
      targetEnergyKj: Math.round(args.energyKj),
      targetProteinG: Math.round(args.proteinG),
      targetsCustom: true,
    })
  },
})

/** Goes back to targets computed from the person's details. */
export const resetTargets = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    const details = detailsOf(profile)
    if (details === null) {
      throw new ConvexError('Finish setting up your profile first')
    }
    const targets = targetsFor(details, profile.energyUnit)
    await ctx.db.patch(profile._id, {
      targetEnergyKj: targets.energyKj,
      targetProteinG: targets.proteinG,
      targetsCustom: false,
    })
  },
})

/** Saves which nudges the phone should schedule. */
export const setReminders = mutation({
  args: { reminders },
  handler: async (ctx, args) => {
    if (!isClockTime(args.reminders.logTime)) {
      throw new ConvexError('Time must be HH:MM')
    }
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { reminders: args.reminders })
    return null
  },
})

/** Saves whether a notification may show what the coach said. */
export const setReplyPreview = mutation({
  args: { show: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { show }) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { replyPreview: show })
    return null
  },
})

/**
 * Works out every profile's targets again, leaving hand-set ones alone.
 * Run once after a change to how targets are rounded:
 *
 *   npx convex run profiles:reworkTargets --prod
 */
export const reworkTargets = internalMutation({
  args: {},
  handler: async (ctx) => {
    let changed = 0
    for await (const profile of ctx.db.query('profiles')) {
      const details = detailsOf(profile)
      if (details === null || profile.targetsCustom === true) {
        continue
      }
      const targets = targetsFor(details, profile.energyUnit)
      if (
        targets.energyKj !== profile.targetEnergyKj ||
        targets.proteinG !== profile.targetProteinG
      ) {
        await ctx.db.patch(profile._id, {
          targetEnergyKj: targets.energyKj,
          targetProteinG: targets.proteinG,
        })
        changed += 1
      }
    }
    return changed
  },
})

const SIGNUP_NOTES = 'Told me when signing up: '
const SIGNUP_MOVES = 'Told me when signing up, about exercise: '

/**
 * Moves what people wrote when signing up out of the coach's memories and
 * onto their profile, where they can now edit it. Run once:
 *
 *   npx convex run profiles:liftSignupNotes --prod
 */
export const liftSignupNotes = internalMutation({
  args: {},
  handler: async (ctx) => {
    let moved = 0
    for await (const memory of ctx.db.query('memories')) {
      const field = memory.text.startsWith(SIGNUP_MOVES)
        ? ('moves' as const)
        : memory.text.startsWith(SIGNUP_NOTES)
          ? ('notes' as const)
          : null
      const profile = field === null ? null : await ctx.db.get(memory.profileId)
      if (field === null || profile === null || profile[field] !== undefined) {
        continue
      }
      const prefix = field === 'moves' ? SIGNUP_MOVES : SIGNUP_NOTES
      await ctx.db.patch(profile._id, {
        [field]: memory.text.slice(prefix.length),
      })
      await ctx.db.delete(memory._id)
      moved += 1
    }
    return moved
  },
})
