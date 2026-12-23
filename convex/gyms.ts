import { ConvexError, v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import {
  equipmentFields,
  equipmentProblem,
  equipmentText,
  MAX_GYM_NAME,
  presentEquipment,
  type Equipment,
} from './lib/equipment'
import { weightUnit, type WeightUnit } from './lib/weight'

// More than a person trains at. Each one shows in the coach's context.
export const MAX_GYMS = 10

export type GymInput = Equipment & {
  name: string
  unit: WeightUnit
  notes?: string
}

/** A person's gyms, in the order they were saved. */
export async function gymsOf(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
): Promise<Doc<'gyms'>[]> {
  return await ctx.db
    .query('gyms')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(MAX_GYMS)
}

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** The gym the person is at now, or null when none is chosen. */
export async function currentGym(
  ctx: QueryCtx,
  profile: Pick<Doc<'profiles'>, '_id' | 'gymId'>,
): Promise<Doc<'gyms'> | null> {
  if (profile.gymId === undefined) {
    return null
  }
  const gym = await ctx.db.get(profile.gymId)
  return gym === null || gym.profileId !== profile._id ? null : gym
}

/**
 * Saves a gym, in place of `gymId` or of one with the same name when there
 * is one. The first gym saved becomes the current one. Returns its id, or
 * a problem in words.
 */
export async function putGym(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  input: GymInput,
  options: { gymId?: Id<'gyms'>; makeCurrent: boolean; keepRest?: boolean },
): Promise<{ id: Id<'gyms'> } | { problem: string }> {
  const name = input.name.trim()
  if (name === '' || name.length > MAX_GYM_NAME) {
    return { problem: `A gym's name must be 1 to ${MAX_GYM_NAME} characters.` }
  }
  const equipment = presentEquipment(input)
  const problem = equipmentProblem(equipment)
  if (problem !== null) {
    return { problem: `Not saved: ${problem}.` }
  }
  const gyms = await gymsOf(ctx, profile._id)
  const clash = gyms.find(
    (gym) => sameName(gym.name, name) && gym._id !== options.gymId,
  )
  if (options.gymId !== undefined && clash !== undefined) {
    return { problem: `There is already a gym called ${clash.name}.` }
  }
  const existing =
    options.gymId === undefined
      ? clash
      : gyms.find((gym) => gym._id === options.gymId)
  if (options.gymId !== undefined && existing === undefined) {
    return { problem: 'That gym is not one of yours.' }
  }
  const notes = input.notes?.trim() ?? ''
  // The form shows every field, so one left empty was cleared. The coach
  // sends only what it heard, so there an empty one is not known.
  const kept = options.keepRest === true ? existing : undefined
  const row = {
    profileId: profile._id,
    name,
    unit: input.unit,
    ...(kept === undefined ? {} : presentEquipment(kept)),
    ...equipment,
    ...(kept?.notes === undefined ? {} : { notes: kept.notes }),
    ...(notes === '' ? {} : { notes }),
  }
  let id: Id<'gyms'>
  if (existing === undefined) {
    if (gyms.length >= MAX_GYMS) {
      return {
        problem: `Not saved: ${MAX_GYMS} gyms are saved already. Remove one under Profile first.`,
      }
    }
    id = await ctx.db.insert('gyms', row)
  } else {
    id = existing._id
    await ctx.db.replace(id, row)
  }
  if (options.makeCurrent || profile.gymId === undefined) {
    await ctx.db.patch(profile._id, { gymId: id })
  }
  return { id }
}

/** "Home: dumbbells 2.5 to 30 every 2.5 kg", for a tool's answer. */
export function gymText(gym: Doc<'gyms'>): string {
  const has = equipmentText(gym, gym.unit)
  return `${gym.name}: ${has === '' ? 'no equipment saved yet' : has}`
}

/** The person's gyms for the equipment screen, with the current one. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return { currentId: null, gyms: [] }
    }
    const current = await currentGym(ctx, profile)
    const gyms = await gymsOf(ctx, profile._id)
    return {
      currentId: current?._id ?? null,
      gyms: gyms.map((gym) => ({
        ...gym,
        summary: equipmentText(gym, gym.unit),
      })),
    }
  },
})

/** Saves a gym from the equipment screen. Weights come in kilograms. */
export const save = mutation({
  args: {
    gymId: v.optional(v.id('gyms')),
    name: v.string(),
    unit: weightUnit,
    ...equipmentFields,
    notes: v.optional(v.string()),
    makeCurrent: v.boolean(),
  },
  handler: async (ctx, { gymId, makeCurrent, ...input }) => {
    const profile = await requireProfile(ctx)
    const saved = await putGym(ctx, profile, input, {
      ...(gymId === undefined ? {} : { gymId }),
      makeCurrent,
    })
    if ('problem' in saved) {
      throw new ConvexError(saved.problem)
    }
    return saved.id
  },
})

/** Chooses the gym they are at now, or none. */
export const setCurrent = mutation({
  args: { gymId: v.union(v.id('gyms'), v.null()) },
  handler: async (ctx, { gymId }) => {
    const profile = await requireProfile(ctx)
    if (gymId === null) {
      await ctx.db.patch(profile._id, { gymId: undefined })
      return
    }
    const gym = await ctx.db.get(gymId)
    if (gym === null || gym.profileId !== profile._id) {
      throw new ConvexError('That gym is not one of yours')
    }
    await ctx.db.patch(profile._id, { gymId })
  },
})

export const remove = mutation({
  args: { gymId: v.id('gyms') },
  handler: async (ctx, { gymId }) => {
    const profile = await requireProfile(ctx)
    const gym = await ctx.db.get(gymId)
    if (gym === null || gym.profileId !== profile._id) {
      throw new ConvexError('That gym is not one of yours')
    }
    await ctx.db.delete(gymId)
    if (profile.gymId === gymId) {
      await ctx.db.patch(profile._id, { gymId: undefined })
    }
  },
})
